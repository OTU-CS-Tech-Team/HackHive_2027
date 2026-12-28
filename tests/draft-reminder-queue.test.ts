import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

import {
  DRAFT_REMINDER_CANCELLED_ERROR,
  DRAFT_REMINDER_DAILY_LIMIT,
  applicationsAreClosed,
  cooldownAnchor,
  isRetryableSendError,
  remainingDailyBudget,
  remainingReminderDays,
  utcDayStartIso,
} from '../src/lib/admin/draft-reminders';
import {
  idempotencyKeyForQueueRow,
  processDraftReminderBatch,
  registrationWindowFromSettings,
  reminderDeadlineIso,
  type DraftReminderQueueStore,
  type QueueRow,
  type RegistrationWindow,
} from '../src/lib/admin/draft-reminder-queue';

const app = (n: number) => `00000000-0000-0000-0000-${String(n).padStart(12, '0')}`;
const queue = (n: number) => `11111111-0000-0000-0000-${String(n).padStart(12, '0')}`;
const RUN = '22222222-0000-0000-0000-000000000001';

type MutableQueueRow = QueueRow & { claimed_at?: string | null };

function memoryStore(
  rows: MutableQueueRow[],
  apps: Record<string, { email: string; first_name: string | null; status: string }>,
  options: { sentToday?: number; window?: RegistrationWindow } = {},
) {
  const claimed = new Set<string>();
  const bumps: { runId: string; deltas: { sent: number; skipped: number; failed: number } }[] = [];
  const store: DraftReminderQueueStore & {
    bumps: typeof bumps;
    rows: MutableQueueRow[];
  } = {
    rows,
    bumps,
    countPending: async () => rows.filter((row) => row.status === 'pending').length,
    countSentSince: async () => options.sentToday ?? rows.filter((row) => row.status === 'sent').length,
    claimPending: async (limit) => {
      const next = rows
        .filter((row) => row.status === 'pending' && !claimed.has(row.id) && !row.claimed_at)
        .slice(0, limit);
      for (const row of next) {
        claimed.add(row.id);
        row.claimed_at = new Date().toISOString();
      }
      return next;
    },
    loadApplications: async (ids) =>
      ids.flatMap((id) => {
        const appRow = apps[id];
        return appRow ? [{ id, ...appRow }] : [];
      }),
    loadRegistrationWindow: async () =>
      options.window ?? { deadline: '2027-01-17T04:59:00.000Z', closed: false },
    markQueueRow: async (id, update) => {
      const row = rows.find((item) => item.id === id);
      if (!row || row.status !== 'pending') return false;
      row.status = update.status;
      row.claimed_at = null;
      return true;
    },
    releaseClaim: async (id) => {
      const row = rows.find((item) => item.id === id);
      if (row && row.status === 'pending') row.claimed_at = null;
      claimed.delete(id);
    },
    skipAllPending: async (errorMessage) => {
      let skipped = 0;
      for (const row of rows) {
        if (row.status === 'pending') {
          row.status = 'skipped';
          row.claimed_at = null;
          skipped += 1;
          bumps.push({ runId: row.run_id, deltas: { sent: 0, skipped: 1, failed: 0 } });
          void errorMessage;
        }
      }
      return skipped;
    },
    bumpRunCounts: async (runId, deltas) => {
      bumps.push({ runId, deltas });
    },
    cancelPending: async (runId) => {
      let cancelled = 0;
      for (const row of rows) {
        if (row.run_id === runId && row.status === 'pending' && !row.claimed_at) {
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

  it('computes the remaining UTC-day budget', () => {
    expect(remainingDailyBudget(0)).toBe(75);
    expect(remainingDailyBudget(40)).toBe(35);
    expect(remainingDailyBudget(75)).toBe(0);
    expect(remainingDailyBudget(90)).toBe(0);
    expect(utcDayStartIso(Date.parse('2026-12-28T15:30:00Z'))).toBe('2026-12-28T00:00:00.000Z');
  });

  it('anchors cooldown to the later of start and latest send', () => {
    expect(cooldownAnchor('2026-12-27T12:00:00Z', '2026-12-28T10:00:00Z')).toBe('2026-12-28T10:00:00.000Z');
    expect(cooldownAnchor('2026-12-28T12:00:00Z', null)).toBe('2026-12-28T12:00:00.000Z');
  });

  it('builds a stable Resend idempotency key per queue row', () => {
    expect(idempotencyKeyForQueueRow(queue(1))).toBe(`draft-reminder/${queue(1)}`);
  });

  it('treats quota and rate-limit responses as retryable', () => {
    expect(isRetryableSendError({ name: 'daily_quota_exceeded', message: 'hit' })).toBe(true);
    expect(isRetryableSendError({ name: 'rate_limit_exceeded', message: 'slow' })).toBe(true);
    expect(isRetryableSendError({ statusCode: 429, message: 'Too Many Requests' })).toBe(true);
    expect(isRetryableSendError({ message: 'bounce' })).toBe(false);
  });

  it('uses the earlier of APPLICATION_DEADLINE and reg_settings.deadline', async () => {
    const { APPLICATION_DEADLINE } = await import('../src/lib/constants');
    const earlier = new Date(APPLICATION_DEADLINE.getTime() - 86_400_000).toISOString();
    const later = new Date(APPLICATION_DEADLINE.getTime() + 86_400_000).toISOString();
    expect(reminderDeadlineIso(earlier, APPLICATION_DEADLINE.getTime() - 172_800_000)).toBe(earlier);
    expect(reminderDeadlineIso(later, APPLICATION_DEADLINE.getTime() - 86_400_000)).toBe(APPLICATION_DEADLINE.toISOString());
    expect(reminderDeadlineIso(null, APPLICATION_DEADLINE.getTime() + 1000)).toBeNull();
  });

  it('closes applications when the switch is off or the deadline passed', async () => {
    const { APPLICATION_DEADLINE } = await import('../src/lib/constants');
    expect(
      applicationsAreClosed({
        now: APPLICATION_DEADLINE.getTime() - 1000,
        applicationDeadlineMs: APPLICATION_DEADLINE.getTime(),
        applicationsOpen: false,
      }),
    ).toBe(true);
    expect(
      applicationsAreClosed({
        now: APPLICATION_DEADLINE.getTime() + 1000,
        applicationDeadlineMs: APPLICATION_DEADLINE.getTime(),
      }),
    ).toBe(true);
    expect(registrationWindowFromSettings({ applications_open: false }, APPLICATION_DEADLINE.getTime() - 1000).closed).toBe(
      true,
    );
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
    const rows: MutableQueueRow[] = Array.from({ length: 80 }, (_, i) => ({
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
  });

  it('only claims the remaining UTC-day budget when some reminders already went out today', async () => {
    const rows: MutableQueueRow[] = Array.from({ length: 20 }, (_, i) => ({
      id: queue(i + 1),
      run_id: RUN,
      application_id: app(i + 1),
      status: 'pending',
    }));
    const apps = Object.fromEntries(
      rows.map((row, i) => [row.application_id, { email: `a${i}@test.com`, first_name: 'Ada', status: 'draft' }]),
    );
    const store = memoryStore(rows, apps, { sentToday: 50 });

    const result = await processDraftReminderBatch(store, { limit: 75, send, pause, gapMs: 0 });

    expect(result.sent).toBe(20);
    expect(send).toHaveBeenCalledTimes(20);
  });

  it('sends nothing when today\'s UTC budget is already used', async () => {
    const rows: MutableQueueRow[] = [{ id: queue(1), run_id: RUN, application_id: app(1), status: 'pending' }];
    const store = memoryStore(rows, { [app(1)]: { email: 'a@test.com', first_name: 'Ada', status: 'draft' } }, { sentToday: 75 });

    const result = await processDraftReminderBatch(store, { limit: 75, send, pause, gapMs: 0 });

    expect(result).toMatchObject({ sent: 0, skipped: 0, failed: [], stoppedReason: 'budget' });
    expect(send).not.toHaveBeenCalled();
    expect(rows[0].status).toBe('pending');
  });

  it('skips applicants who submitted since they were queued', async () => {
    const rows: MutableQueueRow[] = [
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
    expect(send).toHaveBeenCalledWith(
      'draft@test.com',
      expect.objectContaining({
        firstName: 'Draft',
        idempotencyKey: idempotencyKeyForQueueRow(queue(2)),
      }),
    );
    expect(rows.map((row) => row.status)).toEqual(['skipped', 'sent']);
  });

  it('does not email the same queue row twice across batches', async () => {
    const rows: MutableQueueRow[] = [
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
    const rows: MutableQueueRow[] = [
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

  it('stops on quota/rate-limit errors and releases remaining claimed rows back to pending', async () => {
    send
      .mockResolvedValueOnce({ sent: true })
      .mockResolvedValueOnce({ sent: false, error: 'daily quota hit', errorName: 'daily_quota_exceeded', statusCode: 429 });
    const rows: MutableQueueRow[] = [
      { id: queue(1), run_id: RUN, application_id: app(1), status: 'pending' },
      { id: queue(2), run_id: RUN, application_id: app(2), status: 'pending' },
      { id: queue(3), run_id: RUN, application_id: app(3), status: 'pending' },
    ];
    const apps = Object.fromEntries(
      rows.map((row, i) => [row.application_id, { email: `a${i}@test.com`, first_name: 'Ada', status: 'draft' }]),
    );
    const store = memoryStore(rows, apps);

    const result = await processDraftReminderBatch(store, { limit: 75, send, pause, gapMs: 0 });

    expect(result).toMatchObject({ sent: 1, skipped: 0, failed: [], stoppedReason: 'quota' });
    expect(send).toHaveBeenCalledTimes(2);
    expect(rows.map((row) => row.status)).toEqual(['sent', 'pending', 'pending']);
    expect(rows.slice(1).every((row) => !row.claimed_at)).toBe(true);
  });

  it('skips remaining pending rows when applications are closed', async () => {
    const rows: MutableQueueRow[] = [
      { id: queue(1), run_id: RUN, application_id: app(1), status: 'pending' },
      { id: queue(2), run_id: RUN, application_id: app(2), status: 'pending' },
    ];
    const store = memoryStore(rows, {}, { window: { deadline: null, closed: true } });

    const result = await processDraftReminderBatch(store, { limit: 75, send, pause, gapMs: 0 });

    expect(result).toMatchObject({ sent: 0, skipped: 2, failed: [], stoppedReason: 'closed' });
    expect(send).not.toHaveBeenCalled();
    expect(rows.every((row) => row.status === 'skipped')).toBe(true);
  });

  it('cancels only unclaimed pending rows so an in-flight claim can still finish', async () => {
    const rows: MutableQueueRow[] = [
      { id: queue(1), run_id: RUN, application_id: app(1), status: 'sent' },
      { id: queue(2), run_id: RUN, application_id: app(2), status: 'pending', claimed_at: '2026-12-28T12:00:00Z' },
      { id: queue(3), run_id: RUN, application_id: app(3), status: 'pending' },
    ];
    const store = memoryStore(rows, {});
    expect(await store.cancelPending(RUN)).toBe(1);
    expect(rows.map((row) => row.status)).toEqual(['sent', 'pending', 'skipped']);
    expect(DRAFT_REMINDER_CANCELLED_ERROR).toContain('Cancelled');
  });
});
