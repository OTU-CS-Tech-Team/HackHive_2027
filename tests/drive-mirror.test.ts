import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));
vi.mock('@/lib/supabase/server', () => ({ createServiceClient: vi.fn() }));
vi.mock('@/lib/drive', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/drive')>();
  return { ...actual, syncIndemnificationToDrive: vi.fn() };
});

import { createServiceClient } from '@/lib/supabase/server';
import { syncIndemnificationToDrive } from '@/lib/drive';
import { mirrorIndemnificationInBackground } from '@/lib/indemnification/drive-mirror';

const ENV = {
  GOOGLE_DRIVE_CLIENT_ID: 'id',
  GOOGLE_DRIVE_CLIENT_SECRET: 'secret',
  GOOGLE_DRIVE_REFRESH_TOKEN: 'token',
  DRIVE_FOLDER_HACKER: 'h',
  DRIVE_FOLDER_MENTOR: 'm',
  DRIVE_FOLDER_JUDGE: 'j',
  DRIVE_FOLDER_VOLUNTEER: 'v',
};

const input = {
  table: 'role_applications' as const,
  rowId: 'row-1',
  role: 'mentor' as const,
  userId: '1a2b3c4d-0000-4000-8000-000000000000',
  firstName: 'Ada',
  lastName: 'Lovelace',
  pdf: new Uint8Array([1]),
};

function fakeDb(existing: string | null) {
  const update = vi.fn(() => ({ eq: vi.fn(async () => ({ error: null })) }));
  const select = vi.fn(() => ({ eq: vi.fn(() => ({ maybeSingle: vi.fn(async () => ({ data: { drive_file_id: existing }, error: null })) })) }));
  const db = { from: vi.fn(() => ({ select, update })) };
  vi.mocked(createServiceClient).mockReturnValue(db as unknown as ReturnType<typeof createServiceClient>);
  return { db, update };
}

beforeEach(() => Object.assign(process.env, ENV));
afterEach(() => {
  vi.clearAllMocks();
  vi.restoreAllMocks();
  for (const name of Object.keys(ENV)) delete process.env[name];
});

describe('mirrorIndemnificationInBackground', () => {
  it('reuses the stored Drive file and records the result', async () => {
    const { update } = fakeDb('existing-1');
    vi.mocked(syncIndemnificationToDrive).mockResolvedValue('existing-1');
    await mirrorIndemnificationInBackground(input);
    expect(syncIndemnificationToDrive).toHaveBeenCalledWith({
      role: 'mentor',
      fileName: 'Ada_Lovelace_IndemnificationForm.pdf',
      pdf: input.pdf,
      existingFileId: 'existing-1',
    });
    expect(update).toHaveBeenCalledWith(expect.objectContaining({ drive_file_id: 'existing-1', drive_synced_at: expect.any(String) }));
  });

  it('never throws: a Drive failure is only logged', async () => {
    const { update } = fakeDb(null);
    vi.mocked(syncIndemnificationToDrive).mockRejectedValue(new Error('Drive down'));
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    await expect(mirrorIndemnificationInBackground(input)).resolves.toBeUndefined();
    expect(update).not.toHaveBeenCalled();
    expect(error).toHaveBeenCalledWith('Drive mirror failed:', 'role_applications', 'row-1', expect.any(Error));
  });

  it('does nothing without Drive env vars', async () => {
    delete process.env.GOOGLE_DRIVE_CLIENT_ID;
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    await mirrorIndemnificationInBackground(input);
    expect(createServiceClient).not.toHaveBeenCalled();
    expect(syncIndemnificationToDrive).not.toHaveBeenCalled();
  });
});
