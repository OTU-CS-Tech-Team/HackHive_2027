import 'server-only';
import type { ApplicationRole } from '@/lib/application/role-schema';

// Mirrors accepted applicants' indemnification PDFs into a Google Drive folder per
// role, so organizers can browse them without the Supabase dashboard. Supabase
// storage stays the source of truth: this is best effort, and callers log
// failures instead of surfacing them. Talks to the Drive REST API with plain fetch, signed in as one
// Google account through an OAuth refresh token (scope .../auth/drive).
// Without the env vars below, every call is skipped (logged once), so local dev
// and preview deployments keep working.

export type DriveRole = 'hacker' | ApplicationRole;

const FOLDER_ENV: Record<DriveRole, string> = {
  hacker: 'DRIVE_FOLDER_HACKER',
  mentor: 'DRIVE_FOLDER_MENTOR',
  judge: 'DRIVE_FOLDER_JUDGE',
  volunteer: 'DRIVE_FOLDER_VOLUNTEER',
};

const CREDENTIAL_ENV = ['GOOGLE_DRIVE_CLIENT_ID', 'GOOGLE_DRIVE_CLIENT_SECRET', 'GOOGLE_DRIVE_REFRESH_TOKEN'] as const;

const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const UPLOAD_URL = 'https://www.googleapis.com/upload/drive/v3/files';
const FILES_URL = 'https://www.googleapis.com/drive/v3/files';
// supportsAllDrives on every call: harmless for My Drive, required when the folders live
// in a Shared Drive (Drive answers 404 for those without it).

// Each call is capped so a hung Google request can't eat a whole serverless run.
const TIMEOUT_MS = 20_000;
// Refresh this long before Google's stated expiry, so a token never dies mid-upload.
const EXPIRY_MARGIN_MS = 60_000;

const warned = new Set<string>();

function configured(names: readonly string[]): boolean {
  const missing = names.filter((name) => !process.env[name]);
  if (missing.length === 0) return true;
  const key = missing.join(',');
  if (!warned.has(key)) {
    warned.add(key);
    console.warn(`Google Drive mirror skipped: missing ${missing.join(', ')}`);
  }
  return false;
}

/** Whether PDFs for this role get mirrored. Logs the missing env var names once. */
export function isDriveConfigured(role: DriveRole): boolean {
  return configured([...CREDENTIAL_ENV, FOLDER_ENV[role]]);
}

// Drive and most file systems are happy with anything, but organizers download
// these, so keep names to plain letters, digits and dashes.
function namePart(text: string | null | undefined, fallback: string) {
  const cleaned = (text ?? '')
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^A-Za-z0-9 -]+/g, '')
    .trim()
    .replace(/[\s-]+/g, '-')
    .slice(0, 60);
  return cleaned || fallback;
}

/**
 * e.g. "Ada_Lovelace_IndemnificationForm.pdf". The role is already given by the
 * folder. Drive allows duplicate names, and each row tracks its own file id, so
 * two applicants with the same name each keep a separate file.
 */
export function driveFileName(input: { firstName: string | null | undefined; lastName: string | null | undefined }) {
  return `${namePart(input.firstName, 'Unknown')}_${namePart(input.lastName, 'Unknown')}_IndemnificationForm.pdf`;
}

class DriveError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
    this.name = 'DriveError';
  }
}

let cachedToken: { value: string; expiresAt: number } | null = null;
let pendingToken: Promise<string> | null = null;

async function fetchAccessToken(): Promise<string> {
  const response = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: process.env.GOOGLE_DRIVE_CLIENT_ID!,
      client_secret: process.env.GOOGLE_DRIVE_CLIENT_SECRET!,
      refresh_token: process.env.GOOGLE_DRIVE_REFRESH_TOKEN!,
      grant_type: 'refresh_token',
    }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  const body = (await response.json().catch(() => null)) as { access_token?: string; expires_in?: number; error?: string } | null;
  if (!response.ok || !body?.access_token) {
    // Only Google's error code: the response never echoes our secrets, but keep logs short anyway.
    throw new DriveError(`Google token refresh failed (${response.status} ${body?.error ?? 'no body'})`, response.status);
  }
  cachedToken = { value: body.access_token, expiresAt: Date.now() + (body.expires_in ?? 3600) * 1000 - EXPIRY_MARGIN_MS };
  return body.access_token;
}

// One refresh at a time: a batch of uploads shares the same token request.
async function accessToken(): Promise<string> {
  if (cachedToken && cachedToken.expiresAt > Date.now()) return cachedToken.value;
  pendingToken ??= fetchAccessToken().finally(() => {
    pendingToken = null;
  });
  return pendingToken;
}

/** For tests: forget the cached access token and logged warnings. */
export function resetDriveStateForTests() {
  cachedToken = null;
  pendingToken = null;
  warned.clear();
}

function multipartBody(metadata: object, pdf: Uint8Array) {
  const boundary = `hackhive-${crypto.randomUUID()}`;
  const head =
    `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(metadata)}\r\n` +
    `--${boundary}\r\nContent-Type: application/pdf\r\n\r\n`;
  const body = Buffer.concat([Buffer.from(head, 'utf8'), Buffer.from(pdf), Buffer.from(`\r\n--${boundary}--\r\n`, 'utf8')]);
  return { body, contentType: `multipart/related; boundary=${boundary}` };
}

async function upload(method: 'POST' | 'PATCH', url: string, metadata: object, pdf: Uint8Array): Promise<string> {
  // A token Google revoked early (401) gets one fresh retry; anything else is final.
  for (let attempt = 0; ; attempt++) {
    const { body, contentType } = multipartBody(metadata, pdf);
    const response = await fetch(url, {
      method,
      headers: { Authorization: `Bearer ${await accessToken()}`, 'Content-Type': contentType },
      body,
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (response.status === 401 && attempt === 0) {
      cachedToken = null;
      continue;
    }
    const json = (await response.json().catch(() => null)) as { id?: string; error?: { message?: string } } | null;
    if (!response.ok || !json?.id) {
      throw new DriveError(`Drive ${method} failed (${response.status}${json?.error?.message ? `: ${json.error.message}` : ''})`, response.status);
    }
    return json.id;
  }
}

/**
 * Uploads (or, with existingFileId, replaces) one indemnification PDF in the
 * role's Drive folder and returns the Drive file id. Returns null when Drive
 * isn't configured. Throws on Drive errors, so callers decide how to log.
 */
export async function syncIndemnificationToDrive(input: {
  role: DriveRole;
  fileName: string;
  pdf: Uint8Array;
  existingFileId?: string | null;
}): Promise<string | null> {
  if (!isDriveConfigured(input.role)) return null;
  const folderId = process.env[FOLDER_ENV[input.role]]!;

  if (input.existingFileId) {
    try {
      const url = `${UPLOAD_URL}/${encodeURIComponent(input.existingFileId)}?uploadType=multipart&fields=id&supportsAllDrives=true`;
      return await upload('PATCH', url, { name: input.fileName }, input.pdf);
    } catch (error) {
      // An organizer deleted the file from Drive: make a new one instead.
      if (!(error instanceof DriveError && error.status === 404)) throw error;
    }
  }

  return upload('POST', `${UPLOAD_URL}?uploadType=multipart&fields=id&supportsAllDrives=true`, { name: input.fileName, parents: [folderId], mimeType: 'application/pdf' }, input.pdf);
}

/**
 * Moves a Drive file to the trash (organizers can still restore it for 30 days).
 * A file that's already gone counts as done. Returns false when Drive isn't
 * configured. Throws on other Drive errors, so callers decide how to log.
 */
export async function trashDriveFile(fileId: string): Promise<boolean> {
  if (!configured(CREDENTIAL_ENV)) return false;
  const url = `${FILES_URL}/${encodeURIComponent(fileId)}?fields=id&supportsAllDrives=true`;
  for (let attempt = 0; ; attempt++) {
    const response = await fetch(url, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${await accessToken()}`, 'Content-Type': 'application/json; charset=UTF-8' },
      body: JSON.stringify({ trashed: true }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (response.status === 401 && attempt === 0) {
      cachedToken = null;
      continue;
    }
    if (response.ok || response.status === 404) return true;
    const json = (await response.json().catch(() => null)) as { error?: { message?: string } } | null;
    throw new DriveError(`Drive trash failed (${response.status}${json?.error?.message ? `: ${json.error.message}` : ''})`, response.status);
  }
}
