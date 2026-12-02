import { beforeEach, describe, expect, it, vi } from 'vitest';

const ID = '22222222-2222-4222-8222-222222222222';
const ID2 = '33333333-3333-4333-8333-333333333333';

const { state, session, service, afterTasks, drive } = vi.hoisted(() => {
  const state = {
    updated: { role: 'judge' } as Record<string, unknown> | null,
    updateError: null as { message: string } | null,
    deleted: [] as Record<string, unknown>[],
    deleteError: null as { message: string } | null,
    writes: [] as unknown[],
  };
  const session = {
    auth: { getUser: async () => ({ data: { user: { id: 'admin-1' } } }) },
    from: () => {
      const query = { select: () => query, eq: () => query, maybeSingle: async () => ({ data: { user_id: 'admin-1' } }) };
      return query;
    },
  };
  const service = {
    from: () => {
      let deleting = false;
      const query = {
        update: (values: unknown) => (state.writes.push(values), query),
        delete: () => ((deleting = true), query),
        eq: () => query,
        in: () => query,
        select: () => query,
        maybeSingle: async () => ({ data: state.updated, error: state.updateError }),
        then: (resolve: (value: unknown) => void) => resolve(deleting ? { data: state.deleted, error: state.deleteError } : { data: null, error: null }),
      };
      return query;
    },
    storage: { from: () => ({ remove: async () => ({ error: null }) }) },
  };
  return {
    state,
    session,
    service,
    afterTasks: [] as (() => unknown)[],
    drive: { reconcileDriveCopies: vi.fn(), trashDriveCopies: vi.fn() },
  };
});

vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
vi.mock('next/server', () => ({ after: (task: () => unknown) => afterTasks.push(task) }));
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => session, createServiceClient: () => service }));
vi.mock('@/lib/indemnification/drive-mirror', () => drive);

const actions = () => import('../src/app/admin/_roles/actions');
const runAfterTasks = async () => {
  for (const task of afterTasks.splice(0)) await task();
};

beforeEach(() => {
  state.updated = { role: 'judge' };
  state.updateError = null;
  state.deleted = [];
  state.deleteError = null;
  state.writes = [];
  afterTasks.length = 0;
  drive.reconcileDriveCopies.mockReset().mockResolvedValue({});
  drive.trashDriveCopies.mockReset().mockResolvedValue(undefined);
});

describe('setRoleDecision and Google Drive', () => {
  it.each(['accepted', 'waitlisted', 'rejected', null] as const)('syncs the Drive copy after the response when set to %s', async (decision) => {
    const { setRoleDecision } = await actions();

    expect((await setRoleDecision(ID, decision)).ok).toBe(true);

    expect(state.writes).toEqual([{ decision }]);
    // Not before the response: an accept never waits on Drive.
    expect(drive.reconcileDriveCopies).not.toHaveBeenCalled();
    await runAfterTasks();
    // It re-reads the row: accepted uploads, anything else trashes an earlier copy.
    expect(drive.reconcileDriveCopies).toHaveBeenCalledWith([{ table: 'role_applications', id: ID }]);
  });

  it('accepts the same when Drive fails', async () => {
    drive.reconcileDriveCopies.mockRejectedValue(new Error('Drive down'));
    const { setRoleDecision } = await actions();

    expect(await setRoleDecision(ID, 'accepted')).toEqual({ ok: true, message: 'Accepted. Their full dashboard is unlocked.' });
  });

  it('touches Drive for nothing when the save fails or the row is gone', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { setRoleDecision } = await actions();

    state.updateError = { message: 'boom' };
    expect((await setRoleDecision(ID, 'accepted')).ok).toBe(false);
    state.updateError = null;
    state.updated = null;
    expect((await setRoleDecision(ID, 'accepted')).ok).toBe(false);

    expect(afterTasks).toEqual([]);
  });
});

describe('deleteRoleApplications and Google Drive', () => {
  it('trashes the Drive copies of the deleted rows after the response', async () => {
    state.deleted = [
      { email: 'a@test.com', indemnification_path: 'a.pdf', resume_path: null, drive_file_id: 'file-a' },
      { email: 'b@test.com', indemnification_path: 'b.pdf', resume_path: null, drive_file_id: null },
    ];
    const { deleteRoleApplications } = await actions();

    expect(await deleteRoleApplications([ID, ID2])).toEqual({ ok: true, message: 'Deleted 2 applications.' });

    expect(drive.trashDriveCopies).not.toHaveBeenCalled();
    await runAfterTasks();
    expect(drive.trashDriveCopies).toHaveBeenCalledWith(['file-a', null]);
  });

  it('schedules nothing when none had a Drive copy, or the delete failed', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    state.deleted = [{ email: 'a@test.com', indemnification_path: 'a.pdf', resume_path: null, drive_file_id: null }];
    const { deleteRoleApplications } = await actions();
    await deleteRoleApplications([ID]);

    state.deleteError = { message: 'boom' };
    expect((await deleteRoleApplications([ID])).ok).toBe(false);

    expect(afterTasks).toEqual([]);
  });

  it('deletes the same when Drive fails', async () => {
    state.deleted = [{ email: 'a@test.com', indemnification_path: 'a.pdf', resume_path: null, drive_file_id: 'file-a' }];
    drive.trashDriveCopies.mockRejectedValue(new Error('Drive down'));
    const { deleteRoleApplications } = await actions();

    expect(await deleteRoleApplications([ID])).toEqual({ ok: true, message: "Deleted a@test.com's application." });
  });
});
