import { beforeEach, describe, expect, it, vi } from 'vitest';

type Call = { table: string; op: string; values?: unknown; filters: string[]; single?: boolean };
type Result = { data?: unknown; error?: { message: string } | null; count?: number | null };

const { state, client, processDraftReminderBatch, revalidatePath } = vi.hoisted(() => {
  const state = {
    isAdmin: true,
    calls: [] as Call[],
    rpcCalls: [] as { name: string; args: unknown }[],
    pendingCount: 0,
    sentToday: 0,
    latestSentAt: null as string | null,
    drafts: [{ id: '00000000-0000-0000-0000-000000000001' }, { id: '00000000-0000-0000-0000-000000000002' }] as {
      id: string;
    }[],
    lastRun: null as { started_at: string } | null,
    runId: 'aaaaaaaa-0000-0000-0000-000000000099',
    startResult: {
      ok: true,
      code: 'ok',
      run_id: 'aaaaaaaa-0000-0000-0000-000000000099' as string | null,
      queued: 2,
      last_at: null as string | null,
      pending: 0,
      sent_today: 0,
    },
    respond: (() => ({ data: [], error: null })) as (call: Call) => Result,
    rpc: (() => ({ data: null, error: null })) as (name: string, args: Record<string, unknown>) => Result,
  };

  const builder = (table: string) => {
    const call: Call = { table, op: 'select', filters: [] };
    const finish = () => {
      if (table === 'admin_users') return { data: state.isAdmin ? { user_id: 'admin-1' } : null, error: null };
      state.calls.push(call);
      return state.respond(call);
    };
    const query = {
      select: (_columns?: string, options?: { count?: string; head?: boolean }) => {
        if (options?.head && options.count === 'exact' && table === 'draft_reminder_queue') {
          call.op = 'count';
        }
        return query;
      },
      insert: (values: unknown) => Object.assign(call, { op: 'insert', values }) && query,
      update: (values: unknown) => Object.assign(call, { op: 'update', values }) && query,
      eq: (column: string, value: unknown) => (call.filters.push(`${column}=${value}`), query),
      gte: (column: string, value: unknown) => (call.filters.push(`${column}>=${value}`), query),
      is: (column: string, value: unknown) => (call.filters.push(`${column} is ${value}`), query),
      not: (column: string, operator: string, value: unknown) => (call.filters.push(`${column} not ${operator} ${value}`), query),
      or: (filters: string) => (call.filters.push(filters), query),
      order: () => query,
      limit: () => query,
      maybeSingle: async () => {
        call.single = true;
        return finish();
      },
      single: async () => {
        call.single = true;
        return finish();
      },
      then: (resolve: (value: unknown) => void, reject: (error: unknown) => void) => {
        try {
          resolve(finish());
        } catch (error) {
          reject(error);
        }
      },
    };
    return query;
  };

  const client = {
    auth: { getUser: async () => ({ data: { user: { id: 'admin-1' } } }) },
    from: (table: string) => builder(table),
    rpc: async (name: string, args: Record<string, unknown>) => {
      state.rpcCalls.push({ name, args });
      return state.rpc(name, args);
    },
  };

  return {
    state,
    client,
    processDraftReminderBatch: vi.fn(),
    revalidatePath: vi.fn(),
  };
});

vi.mock('server-only', () => ({}));
vi.mock('next/cache', () => ({ revalidatePath, updateTag: vi.fn() }));
vi.mock('next/server', () => ({ after: vi.fn(), connection: async () => {} }));
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => client, createServiceClient: () => client }));
vi.mock('@/lib/admin/draft-reminder-queue', async () => {
  const actual = await vi.importActual<typeof import('../src/lib/admin/draft-reminder-queue')>(
    '../src/lib/admin/draft-reminder-queue',
  );
  return { ...actual, processDraftReminderBatch };
});
vi.mock('@/lib/time', () => ({
  formatDateTime: (iso: string) => iso,
  fromLocalInput: (value: string) => value,
}));

const actions = () => import('../src/app/admin/actions');

beforeEach(() => {
  state.isAdmin = true;
  state.calls = [];
  state.rpcCalls = [];
  state.pendingCount = 0;
  state.sentToday = 0;
  state.latestSentAt = null;
  state.lastRun = null;
  state.drafts = [
    { id: '00000000-0000-0000-0000-000000000001' },
    { id: '00000000-0000-0000-0000-000000000002' },
  ];
  state.startResult = {
    ok: true,
    code: 'ok',
    run_id: state.runId,
    queued: 2,
    last_at: null,
    pending: 0,
    sent_today: 0,
  };
  processDraftReminderBatch.mockReset();
  revalidatePath.mockClear();
  processDraftReminderBatch.mockResolvedValue({ sent: 2, skipped: 0, failed: [] });
  state.rpc = (name) => {
    if (name === 'start_draft_reminder_run_shared') return { data: [state.startResult], error: null };
    return { data: [], error: null };
  };

  state.respond = (call) => {
    if (call.table === 'draft_reminder_queue' && call.op === 'count') {
      if (call.filters.some((filter) => filter.startsWith('status=sent'))) {
        return { data: null, error: null, count: state.sentToday };
      }
      return { data: null, error: null, count: state.pendingCount };
    }
    if (call.table === 'draft_reminder_queue' && call.op === 'select' && call.single) {
      return { data: state.latestSentAt ? { sent_at: state.latestSentAt } : null, error: null };
    }
    if (call.table === 'draft_reminder_runs' && call.op === 'select' && call.single) {
      return { data: state.lastRun, error: null };
    }
    if (call.table === 'draft_reminder_runs' && call.op === 'insert') {
      return { data: { id: state.runId }, error: null };
    }
    if (call.table === 'applications' && call.op === 'select') {
      return { data: state.drafts, error: null };
    }
    if (call.table === 'draft_reminder_queue' && call.op === 'insert') {
      return { data: null, error: null };
    }
    if (call.table === 'draft_reminder_queue' && call.op === 'update') {
      const cancelled = Array.from({ length: state.pendingCount }, (_, i) => ({ id: `q-${i}` }));
      state.pendingCount = 0;
      return { data: cancelled, error: null };
    }
    if (call.table === 'draft_reminder_runs' && call.op === 'update') {
      return { data: null, error: null };
    }
    if (call.table === 'draft_reminder_runs' && call.op === 'select') {
      return { data: { skipped: 0 }, error: null };
    }
    return { data: [], error: null };
  };
});

describe('startDraftReminderRun', () => {
  it('queues every draft and sends within today\'s remaining UTC budget', async () => {
    state.sentToday = 10;
    const { startDraftReminderRun } = await actions();
    const result = await startDraftReminderRun();
    expect(result).toMatchObject({
      ok: true,
      runId: state.runId,
      queued: 2,
      sent: 2,
      skipped: 0,
      pending: 0,
      failed: [],
    });
    expect(state.rpcCalls).toEqual([{ name: 'start_draft_reminder_run_shared', args: undefined }]);
    expect(processDraftReminderBatch).toHaveBeenCalledWith(expect.anything(), { limit: 90 });
  });

  it('blocks a new run while pending queue rows remain', async () => {
    state.startResult = { ...state.startResult, ok: false, code: 'pending', pending: 40, queued: 0, run_id: null };
    const { startDraftReminderRun } = await actions();
    const result = await startDraftReminderRun();
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.message).toMatch(/queued for later days/i);
    expect(processDraftReminderBatch).not.toHaveBeenCalled();
  });

  it('still enforces the 24-hour cooldown from the latest send', async () => {
    state.startResult = {
      ...state.startResult,
      ok: false,
      code: 'cooldown',
      last_at: new Date().toISOString(),
      queued: 0,
      run_id: null,
    };
    const { startDraftReminderRun } = await actions();
    const result = await startDraftReminderRun();
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.message).toMatch(/already went out/i);
  });

  it('blocks a new run when today\'s UTC budget is exhausted', async () => {
    state.startResult = { ...state.startResult, ok: false, code: 'budget', sent_today: 90, queued: 0, run_id: null };
    const { startDraftReminderRun } = await actions();
    const result = await startDraftReminderRun();
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.message).toMatch(/budget is already used/i);
    expect(processDraftReminderBatch).not.toHaveBeenCalled();
  });
});

describe('cancelDraftReminderRun', () => {
  it('marks remaining unclaimed pending rows skipped', async () => {
    state.pendingCount = 3;
    const { cancelDraftReminderRun } = await actions();
    const result = await cancelDraftReminderRun(state.runId);
    expect(result).toEqual({ ok: true, cancelled: 3 });
    const update = state.calls.find((call) => call.table === 'draft_reminder_queue' && call.op === 'update');
    expect(update?.values).toMatchObject({ status: 'skipped', error: 'Cancelled by admin' });
    expect(update?.filters).toContain('claimed_at is null');
  });
});
