import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

import { driveFileName, isDriveConfigured, resetDriveStateForTests, syncIndemnificationToDrive, trashDriveFile } from '@/lib/drive';

const ENV = {
  GOOGLE_DRIVE_CLIENT_ID: 'client-id',
  GOOGLE_DRIVE_CLIENT_SECRET: 'client-secret',
  GOOGLE_DRIVE_REFRESH_TOKEN: 'refresh-token',
  DRIVE_FOLDER_HACKER: 'folder-hacker',
  DRIVE_FOLDER_MENTOR: 'folder-mentor',
  DRIVE_FOLDER_JUDGE: 'folder-judge',
  DRIVE_FOLDER_VOLUNTEER: 'folder-volunteer',
};

const PDF = new Uint8Array([0x25, 0x50, 0x44, 0x46]); // %PDF

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

type Call = { url: string; method: string; headers: Record<string, string>; body: string };

function mockFetch(handler: (call: Call) => Response) {
  const calls: Call[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init: RequestInit = {}) => {
      const body = init.body instanceof URLSearchParams ? init.body.toString() : init.body ? Buffer.from(init.body as Uint8Array).toString('latin1') : '';
      const call = { url, method: init.method ?? 'GET', headers: (init.headers ?? {}) as Record<string, string>, body };
      calls.push(call);
      return handler(call);
    }),
  );
  return calls;
}

const tokenOk = (call: Call) => (call.url.startsWith('https://oauth2.googleapis.com/token') ? json(200, { access_token: 'access-1', expires_in: 3600 }) : null);

beforeEach(() => {
  resetDriveStateForTests();
  Object.assign(process.env, ENV);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  for (const name of Object.keys(ENV)) delete process.env[name];
});

describe('driveFileName', () => {
  it('builds Firstname_Lastname_IndemnificationForm.pdf with safe characters', () => {
    expect(driveFileName({ firstName: 'Zoë Ann', lastName: "O'Brien-Smith" })).toBe('Zoe-Ann_OBrien-Smith_IndemnificationForm.pdf');
  });

  it('falls back when a name has nothing usable', () => {
    expect(driveFileName({ firstName: '李', lastName: '' })).toBe('Unknown_Unknown_IndemnificationForm.pdf');
  });

  it('strips path separators', () => {
    expect(driveFileName({ firstName: '../../etc', lastName: 'a/b\\c' })).toBe('etc_abc_IndemnificationForm.pdf');
  });
});

describe('syncIndemnificationToDrive', () => {
  it('skips (returns null, no requests) and warns once when env vars are missing', async () => {
    delete process.env.GOOGLE_DRIVE_REFRESH_TOKEN;
    const calls = mockFetch(() => json(500, {}));
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(await syncIndemnificationToDrive({ role: 'hacker', fileName: 'a.pdf', pdf: PDF })).toBeNull();
    expect(await syncIndemnificationToDrive({ role: 'hacker', fileName: 'a.pdf', pdf: PDF })).toBeNull();
    expect(calls).toHaveLength(0);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn.mock.calls[0][0]).toContain('GOOGLE_DRIVE_REFRESH_TOKEN');
    expect(warn.mock.calls[0][0]).not.toContain('refresh-token');
  });

  it('is configured per role', () => {
    delete process.env.DRIVE_FOLDER_JUDGE;
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(isDriveConfigured('hacker')).toBe(true);
    expect(isDriveConfigured('judge')).toBe(false);
  });

  it('creates a file in the role folder with a multipart upload', async () => {
    const calls = mockFetch((call) => tokenOk(call) ?? json(200, { id: 'file-1' }));
    const id = await syncIndemnificationToDrive({ role: 'mentor', fileName: 'Lovelace_Ada_mentor_1.pdf', pdf: PDF });
    expect(id).toBe('file-1');

    const [token, create] = calls;
    expect(token.method).toBe('POST');
    expect(token.body).toContain('grant_type=refresh_token');
    expect(token.body).toContain('refresh_token=refresh-token');

    expect(create.method).toBe('POST');
    expect(create.url).toBe('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id&supportsAllDrives=true');
    expect(create.headers.Authorization).toBe('Bearer access-1');
    const boundary = create.headers['Content-Type'].match(/^multipart\/related; boundary=(.+)$/)?.[1];
    expect(boundary).toBeTruthy();
    expect(create.body).toContain(`--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n`);
    expect(create.body).toContain('"parents":["folder-mentor"]');
    expect(create.body).toContain('"name":"Lovelace_Ada_mentor_1.pdf"');
    expect(create.body).toContain('Content-Type: application/pdf\r\n\r\n%PDF\r\n');
    expect(create.body.endsWith(`--${boundary}--\r\n`)).toBe(true);
  });

  it('reuses the access token until it nears expiry', async () => {
    const calls = mockFetch((call) => tokenOk(call) ?? json(200, { id: 'file-1' }));
    await syncIndemnificationToDrive({ role: 'hacker', fileName: 'a.pdf', pdf: PDF });
    await syncIndemnificationToDrive({ role: 'hacker', fileName: 'b.pdf', pdf: PDF });
    expect(calls.filter((c) => c.url.includes('oauth2')).length).toBe(1);

    // Expired: Google said 60s, and we refresh a minute early.
    resetDriveStateForTests();
    const shortLived = mockFetch((call) =>
      call.url.includes('oauth2') ? json(200, { access_token: 'short', expires_in: 60 }) : json(200, { id: 'file-2' }),
    );
    await syncIndemnificationToDrive({ role: 'hacker', fileName: 'a.pdf', pdf: PDF });
    await syncIndemnificationToDrive({ role: 'hacker', fileName: 'b.pdf', pdf: PDF });
    expect(shortLived.filter((c) => c.url.includes('oauth2')).length).toBe(2);
  });

  it('updates the existing file (content and name) instead of creating a duplicate', async () => {
    const calls = mockFetch((call) => tokenOk(call) ?? json(200, { id: 'existing-1' }));
    const id = await syncIndemnificationToDrive({ role: 'hacker', fileName: 'New_Name_hacker_1.pdf', pdf: PDF, existingFileId: 'existing-1' });
    expect(id).toBe('existing-1');
    const update = calls[1];
    expect(update.method).toBe('PATCH');
    expect(update.url).toBe('https://www.googleapis.com/upload/drive/v3/files/existing-1?uploadType=multipart&fields=id&supportsAllDrives=true');
    expect(update.body).toContain('"name":"New_Name_hacker_1.pdf"');
    expect(update.body).not.toContain('parents');
    expect(calls).toHaveLength(2);
  });

  it('creates a new file when the existing one was deleted from Drive (404)', async () => {
    const calls = mockFetch((call) => {
      const token = tokenOk(call);
      if (token) return token;
      return call.method === 'PATCH' ? json(404, { error: { message: 'File not found' } }) : json(200, { id: 'new-1' });
    });
    const id = await syncIndemnificationToDrive({ role: 'volunteer', fileName: 'a.pdf', pdf: PDF, existingFileId: 'gone' });
    expect(id).toBe('new-1');
    expect(calls.map((c) => c.method)).toEqual(['POST', 'PATCH', 'POST']);
    expect(calls[2].body).toContain('"parents":["folder-volunteer"]');
  });

  it('throws on other Drive errors without falling back to create', async () => {
    const calls = mockFetch((call) => tokenOk(call) ?? json(403, { error: { message: 'Insufficient permissions' } }));
    await expect(syncIndemnificationToDrive({ role: 'judge', fileName: 'a.pdf', pdf: PDF, existingFileId: 'x' })).rejects.toThrow(
      'Drive PATCH failed (403: Insufficient permissions)',
    );
    expect(calls).toHaveLength(2);
  });

  it('refreshes the token once when Drive answers 401', async () => {
    let uploads = 0;
    const calls = mockFetch((call) => tokenOk(call) ?? (++uploads === 1 ? json(401, {}) : json(200, { id: 'file-1' })));
    expect(await syncIndemnificationToDrive({ role: 'hacker', fileName: 'a.pdf', pdf: PDF })).toBe('file-1');
    expect(calls.filter((c) => c.url.includes('oauth2')).length).toBe(2);
  });

  it('throws a short error when the refresh token is rejected', async () => {
    mockFetch(() => json(400, { error: 'invalid_grant', error_description: 'Token has been expired or revoked.' }));
    await expect(syncIndemnificationToDrive({ role: 'hacker', fileName: 'a.pdf', pdf: PDF })).rejects.toThrow(
      'Google token refresh failed (400 invalid_grant)',
    );
  });
});

describe('trashDriveFile', () => {
  it('moves the file to the trash, Shared Drives included', async () => {
    const calls = mockFetch((call) => tokenOk(call) ?? json(200, { id: 'file-1' }));
    expect(await trashDriveFile('file-1')).toBe(true);
    const trash = calls[1];
    expect(trash.method).toBe('PATCH');
    expect(trash.url).toBe('https://www.googleapis.com/drive/v3/files/file-1?fields=id&supportsAllDrives=true');
    expect(trash.headers.Authorization).toBe('Bearer access-1');
    expect(JSON.parse(trash.body)).toEqual({ trashed: true });
  });

  it('treats a file that is already gone (404) as done', async () => {
    mockFetch((call) => tokenOk(call) ?? json(404, { error: { message: 'File not found' } }));
    expect(await trashDriveFile('gone')).toBe(true);
  });

  it('throws on other Drive errors', async () => {
    mockFetch((call) => tokenOk(call) ?? json(403, { error: { message: 'Insufficient permissions' } }));
    await expect(trashDriveFile('file-1')).rejects.toThrow('Drive trash failed (403: Insufficient permissions)');
  });

  it('refreshes the token once when Drive answers 401', async () => {
    let tries = 0;
    const calls = mockFetch((call) => tokenOk(call) ?? (++tries === 1 ? json(401, {}) : json(200, { id: 'file-1' })));
    expect(await trashDriveFile('file-1')).toBe(true);
    expect(calls.filter((c) => c.url.includes('oauth2')).length).toBe(2);
  });

  it('needs only the credentials, not a folder, and skips without them', async () => {
    delete process.env.DRIVE_FOLDER_HACKER;
    mockFetch((call) => tokenOk(call) ?? json(200, { id: 'file-1' }));
    expect(await trashDriveFile('file-1')).toBe(true);

    delete process.env.GOOGLE_DRIVE_CLIENT_SECRET;
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const calls = mockFetch(() => json(500, {}));
    expect(await trashDriveFile('file-1')).toBe(false);
    expect(calls).toHaveLength(0);
  });
});
