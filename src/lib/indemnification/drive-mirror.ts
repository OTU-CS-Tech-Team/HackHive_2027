import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { createServiceClient } from '@/lib/supabase/server';
import { driveFileName, isDriveConfigured, syncIndemnificationToDrive, trashDriveFile, type DriveRole } from '@/lib/drive';
import { isApplicationRole } from '@/lib/application/role-schema';

// Keeps Google Drive in step with who is accepted: an accepted applicant's
// indemnification PDF (copied from Supabase storage, the source of truth) sits
// in their role's Drive folder; anyone else's copy goes to the Drive trash.
// Everything here is best effort and never throws: callers run it in after() so
// an admin's accept, release or delete behaves the same with Drive down or unset.
// Failures are only logged, never retried automatically.

export type DriveTable = 'applications' | 'role_applications';
export type DriveRow = { table: DriveTable; id: string };
export type DriveOutcome = 'synced' | 'trashed' | 'unchanged' | 'skipped' | 'failed';

type Row = {
  id: string;
  decision: string | null;
  drive_file_id: string | null;
  indemnification_path: string | null;
  first_name: string | null;
  last_name: string | null;
  role?: string;
};

// A few uploads at once; more would only queue behind each other at Google.
const CONCURRENCY = 4;
// Rows not started by then are left out (logged, not retried), so a run ends
// inside a 60s function even with each Drive call's own 20s cap on top.
const DEADLINE_MS = 30_000;

async function trashAndForget(db: SupabaseClient, table: DriveTable, row: Row): Promise<DriveOutcome> {
  if (!(await trashDriveFile(row.drive_file_id!))) return 'skipped';
  // Only if it still points at the file we trashed: an accept may have replaced it meanwhile.
  const { error } = await db
    .from(table)
    .update({ drive_file_id: null, drive_synced_at: null })
    .eq('id', row.id)
    .eq('drive_file_id', row.drive_file_id!);
  if (error) throw new Error(`Clearing the Drive file id failed: ${error.message}`);
  return 'trashed';
}

async function uploadAccepted(db: SupabaseClient, table: DriveTable, row: Row, role: DriveRole): Promise<DriveOutcome> {
  if (!row.indemnification_path) {
    console.error('Drive mirror skipped: no indemnification PDF on file', table, row.id);
    return 'skipped';
  }
  const { data: file, error: downloadError } = await db.storage.from('indemnifications').download(row.indemnification_path);
  if (downloadError || !file) throw new Error(`Downloading the PDF failed: ${downloadError?.message ?? 'no file'}`);

  // A file already on record (accepted again while it was still there) is updated, not duplicated.
  const fileId = await syncIndemnificationToDrive({
    role,
    fileName: driveFileName({ firstName: row.first_name, lastName: row.last_name }),
    pdf: new Uint8Array(await file.arrayBuffer()),
    existingFileId: row.drive_file_id,
  });
  if (!fileId) return 'skipped';

  // Saved only if they're still accepted and nobody recorded another file in the
  // meantime (un-accepted, deleted, or a second run got there first).
  let save = db
    .from(table)
    .update({ drive_file_id: fileId, drive_synced_at: new Date().toISOString() })
    .eq('id', row.id)
    .eq('decision', 'accepted');
  save = row.drive_file_id ? save.eq('drive_file_id', row.drive_file_id) : save.is('drive_file_id', null);
  const { data: saved, error } = await save.select('id');
  if (error) throw new Error(`Saving the Drive file id failed: ${error.message}`);
  if (!saved?.length) {
    // Lost the race: don't leave behind a file no row points at.
    if (fileId !== row.drive_file_id) await trashDriveFile(fileId);
    return 'unchanged';
  }
  return 'synced';
}

/** Brings one application's Drive copy in line with its current decision. Throws on failure. */
async function reconcileRow(db: SupabaseClient, { table, id }: DriveRow): Promise<DriveOutcome> {
  const columns = `id, decision, drive_file_id, indemnification_path, first_name, last_name${table === 'role_applications' ? ', role' : ''}`;
  const { data, error } = await db.from(table).select(columns).eq('id', id).maybeSingle();
  if (error) throw new Error(`Reading the application failed: ${error.message}`);
  const row = data as Row | null;
  if (!row) return 'unchanged'; // deleted: the delete trashes its file

  if (row.decision !== 'accepted') return row.drive_file_id ? trashAndForget(db, table, row) : 'unchanged';

  const role: DriveRole | null = table === 'applications' ? 'hacker' : isApplicationRole(row.role) ? row.role : null;
  if (!role || !isDriveConfigured(role)) return 'skipped';
  return uploadAccepted(db, table, row, role);
}

/**
 * Re-reads each row and makes Drive match its decision as it is now: accepted →
 * upload (or update) the PDF; anything else with a file on record → trash it.
 * Reading the decision at run time, not the one an admin just clicked, means a
 * quick accept-then-undo still ends right. A few rows at a time, starting none
 * after DEADLINE_MS. Never throws: failures are logged and counted.
 */
export async function reconcileDriveCopies(rows: DriveRow[], { deadlineMs = DEADLINE_MS } = {}): Promise<Record<DriveOutcome, number>> {
  const counts: Record<DriveOutcome, number> = { synced: 0, trashed: 0, unchanged: 0, skipped: 0, failed: 0 };
  if (!rows.length) return counts;
  let db: SupabaseClient;
  try {
    db = createServiceClient();
  } catch (error) {
    console.error('Drive mirror failed: no Supabase service client', error);
    counts.failed = rows.length;
    return counts;
  }

  const started = Date.now();
  let next = 0;
  const worker = async () => {
    while (next < rows.length) {
      const row = rows[next++];
      if (Date.now() - started > deadlineMs) {
        counts.failed++;
        console.error('Drive mirror out of time, not synced:', row.table, row.id);
        continue;
      }
      try {
        counts[await reconcileRow(db, row)]++;
      } catch (error) {
        counts.failed++;
        console.error('Drive mirror failed:', row.table, row.id, error);
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, rows.length) }, worker));
  return counts;
}

/** Trashes the Drive copies of deleted applications. Never throws. */
export async function trashDriveCopies(fileIds: (string | null | undefined)[]): Promise<void> {
  const ids = [...new Set(fileIds.filter((id): id is string => Boolean(id)))];
  await Promise.all(
    ids.map(async (id) => {
      try {
        await trashDriveFile(id);
      } catch (error) {
        console.error('Drive trash failed:', id, error);
      }
    }),
  );
}

/**
 * The Drive files of a user's judge/mentor/volunteer applications, read before
 * deleting their account cascades the rows away. Never throws: on error it logs
 * and returns nothing, so the delete itself goes ahead.
 */
export async function roleDriveFileIds(userId: string): Promise<string[]> {
  try {
    const { data, error } = await createServiceClient()
      .from('role_applications')
      .select('drive_file_id')
      .eq('user_id', userId)
      .not('drive_file_id', 'is', null);
    if (error) throw new Error(error.message);
    return (data ?? []).map((row) => row.drive_file_id as string);
  } catch (error) {
    console.error('Reading Drive files before delete failed:', userId, error);
    return [];
  }
}
