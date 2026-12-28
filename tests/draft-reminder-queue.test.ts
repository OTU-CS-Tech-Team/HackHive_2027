import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

import {
  DRAFT_REMINDER_CANCELLED_ERROR,
  DRAFT_REMINDER_DAILY_LIMIT,
  remainingReminderDays,
} from '../src/lib/admin/draft-reminders';
import {
  idempotencyKeyForQueueRow,
  processDraftReminderBatch,
  reminderDeadlineIso,
  type DraftReminderQueueStore,
  type QueueRow,
} from '../src/lib/admin/draft-reminder-queue';

const app = (n: number) => `00000000-0000-0000-0000-${String(n).padStart(12, '0')}`;
const queue = (n: number) => `11111111-0000-0000-0000-${String(n).padStart(12, '0')}`;
const RUN = '22222222-0000-0000-0000-000000000001';

function memoryStore(rows: QueueRow[], apps: Record<string, { email: string; first_name: string | null; status: string }>) {
  const claimed = new Set<string>();
  const bumps: { runId: string; deltas: { sent: number; skipped: number; failed: number } }[] = [];
  const store: DraftReminderQueueStore & { bumps: typeof bumps; rows: QueueRow[] } = {
    rows,
    bumps,
    countPending: async () => rows.filter((row) => row.status === 'pending').length,
    claimPending: async (limit) => {
      const next = rows.filter((row) => row.status === 'pending' && !claimed.has(row.id)).slice(0, limit);
      for (const row of next) claimed.add(row.id);
      return next;
    },
    loadApplications: async (ids) =>
      ids.flatMap((id) => {
        const appRow = apps[id];
        return appRow ? [{ id, ...appRow }] : [];
      }),
    loadDeadline: async () => '2027-01-17T04:59:00.000Z',
    markQueueRow: async (id, update) => {
      const row = rows.find((item) => item.id === id);
      if (!row || row.status !== 'pending') return false;
      row.status = update.status;
      return true;
    },
    bumpRunCounts: async (runId, deltas) => {
      bumps.push({ runId, deltas });
    },
    cancelPending: async (runId) => {
      let cancelled = 0;
      for (const row of rows) {
        if (row.run_id === runId && row.status === 'pending') {
          row.status = 'skipped';
          cancelled += 1;
        }
      }
      if (cancelled) bumps.push({ runId, deltas: { sent: 0, skipped: cancelled, failed: 0 } });
      return cancelled;
    },
  };
  return store;
}

describe('draft reminder daily helpers', () => {
  it('caps overflow across later days at 75/day', () => {
    expect(DRAFT_REMINDER_DAILY_LIMIT).toBe(75);
    expect(remainingReminderDays(0)).toBe(0);
    expect(remainingReminderDays(75)).toBe(1);
    expect(remainingReminderDays(76)).toBe(2);
    expect(remainingReminderDays(141)).toBe(2);
  });

  it('builds a stable Resend idempotency key per queue row', () => {
    expect(idempotencyKeyForQueueRow(queue(1))).toBe(`draft-reminder/${queue(1)}`);
  });

  it('uses the earlier of APPLICATION_DEADLINE and reg_settings.deadline', async () => {
    const { APPLICATION_DEADLINE } = await import('../src/lib/constants');
    const earlier = new Date(APPLICATION_DEADLINE.getTime() - 86_400_000).toISOString();
    const later = new Date(APPLICATION_DEADLINE.getTime() + 86_400_000).toISOString();
    expect(reminderDeadlineIso(earlier, APPLICATION_DEADLINE.getTime() - 172_800_000)).toBe(earlier);
    expect(reminderDeadlineIso(later, APPLICATION_DEADLINE.getTime() - 86_400_000)).toBe(APPLICATION_DEADLINE.toISOString());
    expect(reminderDeadlineIso(null, APPLICATION_DEADLINE.getTime() + 1000)).toBeNull();
  });
});

describe('processDraftReminderBatch', () => {
  const send = vi.fn();
  const pause = vi.fn(async () => {});

  beforeEach(() => {
    send.mockReset();
    pause.mockReset();
    send.mockResolvedValue({ sent: true });
  });

  it('sends at most 75 and leaves the rest pending', async () => {
    const rows: QueueRow[] = Array.from({ length: 80 }, (_, i) => ({
      id: queue(i + 1),
      run_id: RUN,
      application_id: app(i + 1),
      status: 'pending',
    }));
    const apps = Object.fromEntries(
      rows.map((row, i) => [row.application_id, { email: `a${i}@test.com`, first_name: 'Ada', status: 'draft' }]),
    );
    const store = memoryStore(rows, apps);

    const result = await processDraftReminderBatch(store, { limit: DRAFT_REMINDER_DAILY_LIMIT, send, pause, gapMs: 0 });

    expect(result.sent).toBe(75);
    expect(result.skipped).toBe(0);
    expect(result.failed).toEqual([]);
    expect(send).toHaveBeenCalledTimes(75);
    expect(rows.filter((row) => row.status === 'pending')).toHaveLength(5);
    expect(rows.filter((row) => row.status === 'sent')).toHaveLength(75);
    expect(store.bumps).toEqual([{ runId: RUN, deltas: { sent: 75, skipped: 0, failed: 0 } }]);
  });

  it('skips applicants who submitted since they were queued', async () => {
    const rows: QueueRow[] = [
      { id: queue(1), run_id: RUN, application_id: app(1), status: 'pending' },
      { id: queue(2), run_id: RUN, application_id: app(2), status: 'pending' },
    ];
    const store = memoryStore(rows, {
      [app(1)]: { email: 'done@test.com', first_name: 'Done', status: 'submitted' },
      [app(2)]: { email: 'draft@test.com', first_name: 'Draft', status: 'draft' },
    });

    const result = await processDraftReminderBatch(store, { limit: 75, send, pause, gapMs: 0 });

    expect(result).toMatchObject({ sent: 1, skipped: 1, failed: [] });
    expect(send).toHaveBeenCalledTimes(1);
    expect(send).toHaveBeenCalledWith('draft@test.com', expect.objectContaining({
      firstName: 'Draft',
      idempotencyKey: idempotencyKeyForQueueRow(queue(2)),
    }));
    expect(rows.map((row) => row.status)).toEqual(['skipped', 'sent']);
  });

  it('does not email the same queue row twice across batches', async () => {
    const rows: QueueRow[] = [
      { id: queue(1), run_id: RUN, application_id: app(1), status: 'pending' },
      { id: queue(2), run_id: RUN, application_id: app(2), status: 'pending' },
    ];
    const apps = {
      [app(1)]: { email: 'one@test.com', first_name: 'One', status: 'draft' },
      [app(2)]: { email: 'two@test.com', first_name: 'Two', status: 'draft' },
    };
    const store = memoryStore(rows, apps);

    await processDraftReminderBatch(store, { limit: 1, send, pause, gapMs: 0 });
    await processDraftReminderBatch(store, { limit: 75, send, pause, gapMs: 0 });

    expect(send).toHaveBeenCalledTimes(2);
    expect(send.mock.calls.map((call) => call[0])).toEqual(['one@test.com', 'two@test.com']);
    expect(rows.every((row) => row.status === 'sent')).toBe(true);
  });

  it('records failed sends without claiming remaining pending rows', async () => {
    send.mockResolvedValueOnce({ sent: false, error: 'bounce' }).mockResolvedValue({ sent: true });
    const rows: QueueRow[] = [
      { id: queue(1), run_id: RUN, application_id: app(1), status: 'pending' },
      { id: queue(2), run_id: RUN, application_id: app(2), status: 'pending' },
    ];
    const store = memoryStore(rows, {
      [app(1)]: { email: 'bad@test.com', first_name: 'Bad', status: 'draft' },
      [app(2)]: { email: 'ok@test.com', first_name: 'Ok', status: 'draft' },
    });

    const result = await processDraftReminderBatch(store, { limit: 75, send, pause, gapMs: 0 });

    expect(result.sent).toBe(1);
    expect(result.failed).toEqual([{ email: 'bad@test.com', error: 'bounce', queueId: queue(1) }]);
    expect(rows.map((row) => row.status)).toEqual(['failed', 'sent']);
  });

  it('cancels remaining pending rows so later cron runs skip them', async () => {
    const rows: QueueRow[] = [
      { id: queue(1), run_id: RUN, application_id: app(1), status: 'sent' },
      { id: queue(2), run_id: RUN, application_id: app(2), status: 'pending' },
      { id: queue(3), run_id: RUN, application_id: app(3), status: 'pending' },
    ];
    const store = memoryStore(rows, {});
    expect(await store.cancelPending(RUN)).toBe(2);
    expect(rows.filter((row) => row.status === 'pending')).toHaveLength(0);
    expect(DRAFT_REMINDER_CANCELLED_ERROR).toContain('Cancelled');

    const result = await processDraftReminderBatch(store, { limit: 75, send, pause, gapMs: 0 });
    expect(result).toEqual({ sent: 0, skipped: 0, failed: [] });
    expect(send).not.toHaveBeenCalled();
  });
});
