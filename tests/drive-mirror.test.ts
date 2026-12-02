import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));
vi.mock('@/lib/supabase/server', () => ({ createServiceClient: vi.fn() }));
vi.mock('@/lib/drive', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/drive')>();
  return { ...actual, syncIndemnificationToDrive: vi.fn(), trashDriveFile: vi.fn() };
});

import { createServiceClient } from '@/lib/supabase/server';
import { syncIndemnificationToDrive, trashDriveFile } from '@/lib/drive';
import { reconcileDriveCopies, roleDriveFileIds, trashDriveCopies } from '@/lib/indemnification/drive-mirror';

const ENV = {
  GOOGLE_DRIVE_CLIENT_ID: 'id',
  GOOGLE_DRIVE_CLIENT_SECRET: 'secret',
  GOOGLE_DRIVE_REFRESH_TOKEN: 'token',
  DRIVE_FOLDER_HACKER: 'h',
  DRIVE_FOLDER_MENTOR: 'm',
  DRIVE_FOLDER_JUDGE: 'j',
  DRIVE_FOLDER_VOLUNTEER: 'v',
};

type Row = Record<string, unknown> & { id: string };
const PDF = new Uint8Array([0x25, 0x50, 0x44, 0x46]);

// A tiny in-memory stand-in for the Supabase client: enough of select/update
// with eq/is filters to run the real conditional writes against.
function fakeDb(tables: Record<string, Row[]>, { downloadError = null as string | null } = {}) {
  const downloads: string[] = [];
  const from = (table: string) => {
    let patch: Record<string, unknown> | null = null;
    const filters: ((row: Row) => boolean)[] = [];
    const run = () => {
      const rows = (tables[table] ?? []).filter((row) => filters.every((f) => f(row)));
      if (patch) for (const row of rows) Object.assign(row, patch);
      return { data: rows.map((row) => ({ ...row })), error: null };
    };
    const query = {
      select: () => query,
      update: (values: Record<string, unknown>) => ((patch = values), query),
      eq: (column: string, value: unknown) => (filters.push((row) => row[column] === value), query),
      is: (column: string, value: unknown) => (filters.push((row) => (row[column] ?? null) === value), query),
      not: (column: string, _op: string, value: unknown) => (filters.push((row) => (row[column] ?? null) !== value), query),
      maybeSingle: async () => ({ data: run().data[0] ?? null, error: null }),
      then: (resolve: (value: unknown) => void) => resolve(run()),
    };
    return query;
  };
  const db = {
    from,
    storage: {
      from: () => ({
        download: async (path: string) => {
          downloads.push(path);
          return downloadError ? { data: null, error: { message: downloadError } } : { data: new Blob([PDF]), error: null };
        },
      }),
    },
  };
  vi.mocked(createServiceClient).mockReturnValue(db as unknown as ReturnType<typeof createServiceClient>);
  return { tables, downloads };
}

const app = (fields: Partial<Row> = {}): Row => ({
  id: 'app-1',
  decision: 'accepted',
  drive_file_id: null,
  drive_synced_at: null,
  indemnification_path: 'user-1/form.pdf',
  first_name: 'Ada',
  last_name: 'Lovelace',
  ...fields,
});

beforeEach(() => {
  Object.assign(process.env, ENV);
  vi.mocked(trashDriveFile).mockResolvedValue(true);
});
afterEach(() => {
  vi.clearAllMocks();
  vi.restoreAllMocks();
  for (const name of Object.keys(ENV)) delete process.env[name];
});

describe('reconcileDriveCopies', () => {
  it('uploads an accepted hacker and records the file', async () => {
    const { tables, downloads } = fakeDb({ applications: [app()] });
    vi.mocked(syncIndemnificationToDrive).mockResolvedValue('file-1');

    expect(await reconcileDriveCopies([{ table: 'applications', id: 'app-1' }])).toMatchObject({ synced: 1, failed: 0 });

    expect(downloads).toEqual(['user-1/form.pdf']);
    expect(syncIndemnificationToDrive).toHaveBeenCalledWith({
      role: 'hacker',
      fileName: 'Ada_Lovelace_IndemnificationForm.pdf',
      pdf: PDF,
      existingFileId: null,
    });
    expect(tables.applications[0]).toMatchObject({ drive_file_id: 'file-1', drive_synced_at: expect.any(String) });
  });

  it('uses the role folder for judges, mentors and volunteers', async () => {
    fakeDb({ role_applications: [app({ id: 'role-1', role: 'judge' })] });
    vi.mocked(syncIndemnificationToDrive).mockResolvedValue('file-2');

    await reconcileDriveCopies([{ table: 'role_applications', id: 'role-1' }]);

    expect(syncIndemnificationToDrive).toHaveBeenCalledWith(expect.objectContaining({ role: 'judge' }));
  });

  it.each(['waitlisted', 'rejected', null])('does not upload anyone whose decision is %s', async (decision) => {
    const { downloads } = fakeDb({ applications: [app({ decision })] });

    expect(await reconcileDriveCopies([{ table: 'applications', id: 'app-1' }])).toMatchObject({ unchanged: 1 });

    expect(downloads).toEqual([]);
    expect(syncIndemnificationToDrive).not.toHaveBeenCalled();
    expect(trashDriveFile).not.toHaveBeenCalled();
  });

  it('trashes the copy of someone no longer accepted (or cleared) and forgets it', async () => {
    const { tables } = fakeDb({
      applications: [app({ decision: 'waitlisted', drive_file_id: 'file-1', drive_synced_at: 'x' })],
      role_applications: [app({ id: 'role-1', role: 'mentor', decision: null, drive_file_id: 'file-2' })],
    });

    const counts = await reconcileDriveCopies([
      { table: 'applications', id: 'app-1' },
      { table: 'role_applications', id: 'role-1' },
    ]);

    expect(counts).toMatchObject({ trashed: 2, failed: 0 });
    expect(vi.mocked(trashDriveFile).mock.calls).toEqual([['file-1'], ['file-2']]);
    expect(tables.applications[0]).toMatchObject({ drive_file_id: null, drive_synced_at: null });
    expect(tables.role_applications[0]).toMatchObject({ drive_file_id: null });
    expect(syncIndemnificationToDrive).not.toHaveBeenCalled();
  });

  it('updates the existing file when accepted while one is still on record', async () => {
    const { tables } = fakeDb({ applications: [app({ drive_file_id: 'file-1' })] });
    vi.mocked(syncIndemnificationToDrive).mockResolvedValue('file-1');

    expect(await reconcileDriveCopies([{ table: 'applications', id: 'app-1' }])).toMatchObject({ synced: 1 });

    expect(syncIndemnificationToDrive).toHaveBeenCalledWith(expect.objectContaining({ existingFileId: 'file-1' }));
    expect(tables.applications[0].drive_file_id).toBe('file-1');
  });

  it('uploads a fresh file on re-accept after the old one was trashed', async () => {
    const { tables } = fakeDb({ applications: [app({ decision: 'rejected', drive_file_id: 'old' })] });
    await reconcileDriveCopies([{ table: 'applications', id: 'app-1' }]);
    tables.applications[0].decision = 'accepted';
    vi.mocked(syncIndemnificationToDrive).mockResolvedValue('new');

    await reconcileDriveCopies([{ table: 'applications', id: 'app-1' }]);

    expect(syncIndemnificationToDrive).toHaveBeenCalledWith(expect.objectContaining({ existingFileId: null }));
    expect(tables.applications[0].drive_file_id).toBe('new');
  });

  it('trashes its own upload when the applicant was un-accepted meanwhile', async () => {
    const { tables } = fakeDb({ applications: [app()] });
    vi.mocked(syncIndemnificationToDrive).mockImplementation(async () => {
      tables.applications[0].decision = 'rejected';
      return 'file-1';
    });

    expect(await reconcileDriveCopies([{ table: 'applications', id: 'app-1' }])).toMatchObject({ unchanged: 1, synced: 0 });

    expect(tables.applications[0].drive_file_id).toBeNull();
    expect(trashDriveFile).toHaveBeenCalledWith('file-1');
  });

  it('trashes its own upload when another run recorded a file first', async () => {
    const { tables } = fakeDb({ applications: [app()] });
    vi.mocked(syncIndemnificationToDrive).mockImplementation(async () => {
      tables.applications[0].drive_file_id = 'winner';
      return 'loser';
    });

    await reconcileDriveCopies([{ table: 'applications', id: 'app-1' }]);

    expect(tables.applications[0].drive_file_id).toBe('winner');
    expect(trashDriveFile).toHaveBeenCalledWith('loser');
  });

  it('does nothing for a row deleted meanwhile', async () => {
    fakeDb({ applications: [] });
    expect(await reconcileDriveCopies([{ table: 'applications', id: 'app-1' }])).toMatchObject({ unchanged: 1 });
    expect(syncIndemnificationToDrive).not.toHaveBeenCalled();
  });

  it('never throws: a Drive failure is logged and the rest still run', async () => {
    const { tables } = fakeDb({ applications: [app(), app({ id: 'app-2' })] });
    vi.mocked(syncIndemnificationToDrive).mockRejectedValueOnce(new Error('Drive down')).mockResolvedValueOnce('file-2');
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});

    const counts = await reconcileDriveCopies([
      { table: 'applications', id: 'app-1' },
      { table: 'applications', id: 'app-2' },
    ]);

    expect(counts).toMatchObject({ synced: 1, failed: 1 });
    expect(tables.applications[0].drive_file_id).toBeNull();
    expect(tables.applications[1].drive_file_id).toBe('file-2');
    expect(error).toHaveBeenCalledWith('Drive mirror failed:', 'applications', 'app-1', expect.any(Error));
  });

  it('keeps the file id when trashing fails, so nothing is lost track of', async () => {
    const { tables } = fakeDb({ applications: [app({ decision: 'waitlisted', drive_file_id: 'file-1' })] });
    vi.mocked(trashDriveFile).mockRejectedValue(new Error('Drive down'));
    vi.spyOn(console, 'error').mockImplementation(() => {});

    expect(await reconcileDriveCopies([{ table: 'applications', id: 'app-1' }])).toMatchObject({ failed: 1 });
    expect(tables.applications[0].drive_file_id).toBe('file-1');
  });

  it('logs a failed PDF download without uploading', async () => {
    fakeDb({ applications: [app()] }, { downloadError: 'Object not found' });
    vi.spyOn(console, 'error').mockImplementation(() => {});

    expect(await reconcileDriveCopies([{ table: 'applications', id: 'app-1' }])).toMatchObject({ failed: 1 });
    expect(syncIndemnificationToDrive).not.toHaveBeenCalled();
  });

  it('starts nothing new after its deadline', async () => {
    fakeDb({ applications: [app()] });
    vi.spyOn(console, 'error').mockImplementation(() => {});

    expect(await reconcileDriveCopies([{ table: 'applications', id: 'app-1' }], { deadlineMs: -1 })).toMatchObject({ failed: 1 });
    expect(syncIndemnificationToDrive).not.toHaveBeenCalled();
  });

  it('skips accepted rows when Drive is not set up for that role', async () => {
    delete process.env.DRIVE_FOLDER_HACKER;
    const { downloads } = fakeDb({ applications: [app()] });
    vi.spyOn(console, 'warn').mockImplementation(() => {});

    expect(await reconcileDriveCopies([{ table: 'applications', id: 'app-1' }])).toMatchObject({ skipped: 1 });
    expect(downloads).toEqual([]);
  });

  it('never throws without a Supabase service client', async () => {
    vi.mocked(createServiceClient).mockImplementation(() => {
      throw new Error('no key');
    });
    vi.spyOn(console, 'error').mockImplementation(() => {});

    expect(await reconcileDriveCopies([{ table: 'applications', id: 'app-1' }])).toMatchObject({ failed: 1 });
  });
});

describe('trashDriveCopies', () => {
  it('trashes each distinct file once and only logs failures', async () => {
    vi.mocked(trashDriveFile).mockRejectedValueOnce(new Error('Drive down'));
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});

    await expect(trashDriveCopies(['a', null, 'b', 'a', undefined])).resolves.toBeUndefined();

    expect(vi.mocked(trashDriveFile).mock.calls).toEqual([['a'], ['b']]);
    expect(error).toHaveBeenCalledWith('Drive trash failed:', 'a', expect.any(Error));
  });
});

describe('roleDriveFileIds', () => {
  it("lists a user's role application Drive files", async () => {
    fakeDb({
      role_applications: [
        { id: 'r1', user_id: 'u1', drive_file_id: 'f1' },
        { id: 'r2', user_id: 'u1', drive_file_id: null },
        { id: 'r3', user_id: 'u2', drive_file_id: 'f3' },
      ],
    });
    expect(await roleDriveFileIds('u1')).toEqual(['f1']);
  });

  it('returns nothing rather than throwing', async () => {
    vi.mocked(createServiceClient).mockImplementation(() => {
      throw new Error('no key');
    });
    vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(await roleDriveFileIds('u1')).toEqual([]);
  });
});
