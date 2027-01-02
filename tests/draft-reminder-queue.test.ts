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

type MutableQueueRow = QueueRow & { claimed_at?: string | null; sent_at?: string | null };

function memoryStore(
  rows: MutableQueueRow[],
  apps: Record<string, { email: string; first_name: string | null; status: string }>,
  options: {
    sentToday?: number;
    sentTodayDay?: string;
    window?: RegistrationWindow | (() => RegistrationWindow);
    clock?: () => number;
  } = {},
) {
  const claimed = new Set<string>();
  const store: DraftReminderQueueStore & {
    rows: MutableQueueRow[];
  } = {
    rows,
    countPending: async () => rows.filter((row) => row.status === 'pending').length,
    countSentSince: async (sinceIso) => {
      const counted = rows.filter((row) => row.status === 'sent' && (!row.sent_at || row.sent_at >= sinceIso)).length;
      if (options.sentToday != null && (!options.sentTodayDay || options.sentTodayDay === sinceIso)) {
        return options.sentToday + counted;
      }
      return counted;
    },
    claimPending: async (limit) => {
      const now = options.clock?.() ?? Date.now();
      const sentToday = await store.countSentSince(utcDayStartIso(now));
      const inflight = rows.filter((row) => row.status === 'pending' && row.claimed_at).length;
      const remaining = remainingDailyBudget(sentToday + inflight);
      const next = rows
        .filter((row) => row.status === 'pending' && !claimed.has(row.id) && !row.claimed_at)
        .slice(0, Math.min(limit, remaining));
      for (const row of next) {
        claimed.add(row.id);
        row.claimed_at = new Date(now).toISOString();
      }
      return next;
    },
    loadApplications: async (ids) =>
      ids.flatMap((id) => {
        const appRow = apps[id];
        return appRow ? [{ id, ...appRow }] : [];
      }),
    loadRegistrationWindow: async () => {
      if (typeof options.window === 'function') return options.window();
      return options.window ?? { deadline: '2027-01-17T04:59:00.000Z', closed: false };
    },
    markQueueRow: async (id, update) => {
      const row = rows.find((item) => item.id === id);
      if (!row || row.status !== 'pending' || !row.claimed_at) return false;
      row.status = update.status;
      row.claimed_at = null;
      row.sent_at = update.sent_at;
      claimed.delete(id);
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
        if (row.status === 'pending' && !row.claimed_at) {
          row.status = 'skipped';
          skipped += 1;
          void errorMessage;
        }
      }
      return skipped;
    },
    cancelPending: async (runId) => {
      let cancelled = 0;
      for (const row of rows) {
        if (row.run_id === runId && row.status === 'pending' && !row.claimed_at) {
          row.status = 'skipped';
          cancelled += 1;
        }
      }
      return cancelled;
    },
  };
  return store;
}

describe('draft reminder daily helpers', () => {
  it('caps overflow across later days at 90/day', () => {
    expect(DRAFT_REMINDER_DAILY_LIMIT).toBe(90);
    expect(remainingReminderDays(0)).toBe(0);
    expect(remainingReminderDays(90)).toBe(1);
    expect(remainingReminderDays(91)).toBe(2);
    expect(remainingReminderDays(180)).toBe(2);
  });

  it('computes the remaining UTC-day budget', () => {
    expect(remainingDailyBudget(0)).toBe(90);
    expect(remainingDailyBudget(40)).toBe(50);
    expect(remainingDailyBudget(90)).toBe(0);
    expect(remainingDailyBudget(100)).toBe(0);
    expect(utcDayStartIso(Date.parse('2026-12-28T15:30:00Z'))).toBe('2026-12-28T00:00:00.000Z');
  });

  it('anchors cooldown to the later of start and latest send', () => {
    expect(cooldownAnchor('2026-12-27T12:00:00Z', '2026-12-28T10:00:00Z')).toBe('2026-12-28T10:00:00.000Z');
    expect(cooldownAnchor('2026-12-28T12:00:00Z', null)).toBe('2026-12-28T12:00:00.000Z');
  });

  it('builds a stable Resend idempotency key per queue row', () => {
    expect(idempotencyKeyForQueueRow(queue(1))).toBe(`draft-reminder/${queue(1)}`);
  });

  it('treats quota, 5xx, and config errors as retryable and bounces as terminal', () => {
    expect(isRetryableSendError({ name: 'daily_quota_exceeded', message: 'hit' })).toBe(true);
    expect(isRetryableSendError({ name: 'rate_limit_exceeded', message: 'slow' })).toBe(true);
    expect(isRetryableSendError({ statusCode: 429, message: 'Too Many Requests' })).toBe(true);
    expect(isRetryableSendError({ statusCode: 503, message: 'unavailable' })).toBe(true);
    expect(isRetryableSendError({ message: 'RESEND_API_KEY is not set.' })).toBe(true);
    expect(isRetryableSendError({ message: 'NEXT_PUBLIC_SITE_URL is not set.' })).toBe(true);
    expect(isRetryableSendError({ message: 'fetch failed' })).toBe(true);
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

  it('sends at most 90 and leaves the rest pending', async () => {
    const rows: MutableQueueRow[] = Array.from({ length: 95 }, (_, i) => ({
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

    expect(result.sent).toBe(90);
    expect(result.skipped).toBe(0);
    expect(result.failed).toEqual([]);
    expect(send).toHaveBeenCalledTimes(90);
    expect(rows.filter((row) => row.status === 'pending')).toHaveLength(5);
    expect(rows.filter((row) => row.status === 'sent')).toHaveLength(90);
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

    const result = await processDraftReminderBatch(store, { limit: 90, send, pause, gapMs: 0 });

    expect(result.sent).toBe(20);
    expect(send).toHaveBeenCalledTimes(20);
  });

  it('sends nothing when today\'s UTC budget is already used', async () => {
    const rows: MutableQueueRow[] = [{ id: queue(1), run_id: RUN, application_id: app(1), status: 'pending' }];
    const store = memoryStore(rows, { [app(1)]: { email: 'a@test.com', first_name: 'Ada', status: 'draft' } }, { sentToday: 90 });

    const result = await processDraftReminderBatch(store, { limit: 90, send, pause, gapMs: 0 });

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

    const result = await processDraftReminderBatch(store, { limit: 90, send, pause, gapMs: 0 });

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
    await processDraftReminderBatch(store, { limit: 90, send, pause, gapMs: 0 });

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

    const result = await processDraftReminderBatch(store, { limit: 90, send, pause, gapMs: 0 });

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

    const result = await processDraftReminderBatch(store, { limit: 90, send, pause, gapMs: 0 });

    expect(result).toMatchObject({ sent: 1, skipped: 0, failed: [], stoppedReason: 'quota' });
    expect(send).toHaveBeenCalledTimes(2);
    expect(rows.map((row) => row.status)).toEqual(['sent', 'pending', 'pending']);
    expect(rows.slice(1).every((row) => !row.claimed_at)).toBe(true);
  });

  it('leaves 5xx and config failures pending instead of marking them failed', async () => {
    send.mockResolvedValueOnce({ sent: false, error: 'upstream', statusCode: 503 });
    const rows: MutableQueueRow[] = [
      { id: queue(1), run_id: RUN, application_id: app(1), status: 'pending' },
      { id: queue(2), run_id: RUN, application_id: app(2), status: 'pending' },
    ];
    const store = memoryStore(rows, {
      [app(1)]: { email: 'one@test.com', first_name: 'One', status: 'draft' },
      [app(2)]: { email: 'two@test.com', first_name: 'Two', status: 'draft' },
    });

    const result = await processDraftReminderBatch(store, { limit: 90, send, pause, gapMs: 0 });

    expect(result).toMatchObject({ sent: 0, skipped: 0, failed: [], stoppedReason: 'quota' });
    expect(rows.every((row) => row.status === 'pending' && !row.claimed_at)).toBe(true);
  });

  it('skips remaining pending rows when applications are closed', async () => {
    const rows: MutableQueueRow[] = [
      { id: queue(1), run_id: RUN, application_id: app(1), status: 'pending' },
      { id: queue(2), run_id: RUN, application_id: app(2), status: 'pending' },
    ];
    const store = memoryStore(rows, {}, { window: { deadline: null, closed: true } });

    const result = await processDraftReminderBatch(store, { limit: 90, send, pause, gapMs: 0 });

    expect(result).toMatchObject({ sent: 0, skipped: 2, failed: [], stoppedReason: 'closed' });
    expect(send).not.toHaveBeenCalled();
    expect(rows.every((row) => row.status === 'skipped')).toBe(true);
  });

  it('rechecks the registration window before each send and skips claimed rows if applications close', async () => {
    let loads = 0;
    const rows: MutableQueueRow[] = [
      { id: queue(1), run_id: RUN, application_id: app(1), status: 'pending' },
      { id: queue(2), run_id: RUN, application_id: app(2), status: 'pending' },
    ];
    const store = memoryStore(
      rows,
      {
        [app(1)]: { email: 'one@test.com', first_name: 'One', status: 'draft' },
        [app(2)]: { email: 'two@test.com', first_name: 'Two', status: 'draft' },
      },
      {
        window: () => {
          loads += 1;
          return loads <= 2 ? { deadline: '2027-01-17T04:59:00.000Z', closed: false } : { deadline: null, closed: true };
        },
      },
    );

    const result = await processDraftReminderBatch(store, { limit: 90, send, pause, gapMs: 0 });

    expect(send).toHaveBeenCalledTimes(1);
    expect(result.sent).toBe(1);
    expect(result.stoppedReason).toBe('closed');
    expect(rows.map((row) => row.status)).toEqual(['sent', 'skipped']);
  });

  it('does not skip in-flight claimed rows when applications close', async () => {
    const rows: MutableQueueRow[] = [
      { id: queue(1), run_id: RUN, application_id: app(1), status: 'pending', claimed_at: '2026-12-28T12:00:00Z' },
      { id: queue(2), run_id: RUN, application_id: app(2), status: 'pending' },
    ];
    const store = memoryStore(rows, {});
    expect(await store.skipAllPending('Applications closed')).toBe(1);
    expect(rows.map((row) => row.status)).toEqual(['pending', 'skipped']);
  });

  it('stamps each send with its own completion time and can continue after midnight', async () => {
    let now = Date.parse('2026-12-28T23:59:50Z');
    const clock = () => now;
    send.mockImplementation(async () => {
      now += 20_000;
      return { sent: true };
    });
    const rows: MutableQueueRow[] = [
      { id: queue(1), run_id: RUN, application_id: app(1), status: 'pending' },
      { id: queue(2), run_id: RUN, application_id: app(2), status: 'pending' },
    ];
    const store = memoryStore(
      rows,
      {
        [app(1)]: { email: 'one@test.com', first_name: 'One', status: 'draft' },
        [app(2)]: { email: 'two@test.com', first_name: 'Two', status: 'draft' },
      },
      { clock, sentToday: 74, sentTodayDay: '2026-12-28T00:00:00.000Z' },
    );

    const result = await processDraftReminderBatch(store, { limit: 90, send, pause, gapMs: 0, clock });

    expect(result.sent).toBe(2);
    expect(rows[0].sent_at).toBe('2026-12-29T00:00:10.000Z');
    expect(rows[1].sent_at).toBe('2026-12-29T00:00:30.000Z');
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
