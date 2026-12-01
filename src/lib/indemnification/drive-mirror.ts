import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { createServiceClient } from '@/lib/supabase/server';
import { driveFileName, isDriveConfigured, syncIndemnificationToDrive, type DriveRole } from '@/lib/drive';
import { APPLICATION_ROLES } from '@/lib/application/role-schema';

// Copies indemnification PDFs from Supabase storage (the source of truth) into
// Google Drive and records the Drive file on the application row. Nothing here
// ever throws to a caller that's handling a submission.

type Table = 'applications' | 'role_applications';

type MirrorInput = {
  table: Table;
  rowId: string;
  role: DriveRole;
  userId: string;
  firstName: string | null;
  lastName: string | null;
  pdf: Uint8Array;
};

async function mirrorRow(db: SupabaseClient, input: MirrorInput, existingFileId: string | null): Promise<'synced' | 'skipped'> {
  const fileId = await syncIndemnificationToDrive({
    role: input.role,
    fileName: driveFileName({ firstName: input.firstName, lastName: input.lastName }),
    pdf: input.pdf,
    existingFileId,
  });
  if (!fileId) return 'skipped';
  const { error } = await db
    .from(input.table)
    .update({ drive_file_id: fileId, drive_synced_at: new Date().toISOString() })
    .eq('id', input.rowId);
  if (error) throw new Error(`Saving the Drive file id failed: ${error.message}`);
  return 'synced';
}

/**
 * For after(): mirrors a freshly submitted PDF. Reuses the row's Drive file if
 * it already has one, so a resubmission updates it instead of adding a copy.
 * Only ever logs on failure; the admin "Sync PDFs to Drive" button retries.
 */
export async function mirrorIndemnificationInBackground(input: MirrorInput) {
  try {
    // Skipped (and the missing env vars logged once) on deployments without Drive.
    if (!isDriveConfigured(input.role)) return;
    const db = createServiceClient();
    const { data, error } = await db.from(input.table).select('drive_file_id').eq('id', input.rowId).maybeSingle();
    if (error) throw new Error(`Reading the Drive file id failed: ${error.message}`);
    await mirrorRow(db, input, (data?.drive_file_id as string | null | undefined) ?? null);
  } catch (error) {
    console.error('Drive mirror failed:', input.table, input.rowId, error);
  }
}

/** Rows per "Sync PDFs to Drive" click: downloads + uploads that fit well inside a 60s function. */
export const DRIVE_BACKLOG_LIMIT = 50;
const CONCURRENCY = 3;
// Just-submitted rows are left to their own after() upload, so both don't create a file.
const GRACE_MS = 2 * 60_000;

type BacklogRow = {
  id: string;
  user_id: string;
  first_name: string | null;
  last_name: string | null;
  indemnification_path: string;
  role?: string;
};

function backlogQuery(db: SupabaseClient, table: Table, columns: string, head = false) {
  let query = db
    .from(table)
    .select(columns, head ? { count: 'exact', head: true } : undefined)
    .is('drive_file_id', null)
    .not('indemnification_path', 'is', null)
    .not('submitted_at', 'is', null)
    .lt('submitted_at', new Date(Date.now() - GRACE_MS).toISOString());
  if (table === 'applications') query = query.eq('status', 'submitted');
  return query;
}

/** How many submitted PDFs aren't in Drive yet (hackers + roles). Throws on query errors. */
export async function countDriveBacklog(db: SupabaseClient = createServiceClient()) {
  const [hackers, roles] = await Promise.all([
    backlogQuery(db, 'applications', 'id', true),
    backlogQuery(db, 'role_applications', 'id', true),
  ]);
  if (hackers.error || roles.error) throw new Error((hackers.error ?? roles.error)!.message);
  return (hackers.count ?? 0) + (roles.count ?? 0);
}

export type DriveBacklogResult =
  | { ok: true; synced: number; failed: number; remaining: number }
  | { ok: false; error: string };

/**
 * Mirrors up to `limit` PDFs that have no Drive file yet, downloading each from
 * the indemnifications bucket. Oldest first. remaining counts what's still
 * unsynced afterwards, including this run's failures.
 */
export async function syncDriveBacklog({ limit = DRIVE_BACKLOG_LIMIT, db = createServiceClient() as SupabaseClient } = {}): Promise<DriveBacklogResult> {
  const missing = (['hacker', ...APPLICATION_ROLES] as DriveRole[]).filter((role) => !isDriveConfigured(role));
  if (missing.length === 4) return { ok: false, error: 'Google Drive isn’t set up on this deployment (missing GOOGLE_DRIVE_* / DRIVE_FOLDER_* env vars).' };

  const columns = 'id, user_id, first_name, last_name, indemnification_path';
  const total = await countDriveBacklog(db);
  const { data: hackers, error: hackerError } = await backlogQuery(db, 'applications', columns).order('submitted_at').limit(limit);
  if (hackerError) return { ok: false, error: hackerError.message };
  const rows: { table: Table; row: BacklogRow }[] = ((hackers ?? []) as unknown as BacklogRow[]).map((row) => ({ table: 'applications', row }));
  if (rows.length < limit) {
    const { data: roleRows, error: roleError } = await backlogQuery(db, 'role_applications', `${columns}, role`)
      .order('submitted_at')
      .limit(limit - rows.length);
    if (roleError) return { ok: false, error: roleError.message };
    rows.push(...((roleRows ?? []) as unknown as BacklogRow[]).map((row) => ({ table: 'role_applications' as const, row })));
  }

  let synced = 0;
  let failed = 0;
  let next = 0;
  const worker = async () => {
    while (next < rows.length) {
      const { table, row } = rows[next++];
      const role = (table === 'applications' ? 'hacker' : row.role) as DriveRole;
      try {
        const { data: file, error } = await db.storage.from('indemnifications').download(row.indemnification_path);
        if (error || !file) throw new Error(`Download failed: ${error?.message ?? 'no file'}`);
        const pdf = new Uint8Array(await file.arrayBuffer());
        const input = { table, rowId: row.id, role, userId: row.user_id, firstName: row.first_name, lastName: row.last_name, pdf };
        if ((await mirrorRow(db, input, null)) === 'synced') synced++;
        else failed++; // this role's folder isn't configured
      } catch (error) {
        failed++;
        console.error('Drive backlog sync failed:', table, row.id, error);
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, rows.length) }, worker));
  return { ok: true, synced, failed, remaining: Math.max(0, total - synced) };
}
