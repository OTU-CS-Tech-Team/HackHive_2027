import { beforeEach, describe, expect, it, vi } from 'vitest';

const { processDraftReminderBatch, countPending, createServiceClient } = vi.hoisted(() => ({
  processDraftReminderBatch: vi.fn(),
  countPending: vi.fn(),
  createServiceClient: vi.fn(),
}));

vi.mock('server-only', () => ({}));
vi.mock('@/lib/admin/draft-reminder-queue', () => ({ processDraftReminderBatch }));
vi.mock('@/lib/admin/draft-reminder-store', () => ({
  draftReminderStore: () => ({ countPending }),
}));
vi.mock('@/lib/supabase/server', () => ({ createServiceClient }));

const { GET } = await import('../src/app/api/cron/draft-reminders/route');

function call(auth?: string) {
  return GET(
    new Request('http://localhost/api/cron/draft-reminders', {
      headers: auth ? { authorization: auth } : undefined,
    }),
  );
}

describe('GET /api/cron/draft-reminders', () => {
  beforeEach(() => {
    process.env.CRON_SECRET = 'test-cron-secret';
    processDraftReminderBatch.mockReset();
    countPending.mockReset();
    createServiceClient.mockReset();
    createServiceClient.mockReturnValue({});
    countPending.mockResolvedValue(12);
    processDraftReminderBatch.mockResolvedValue({
      sent: 10,
      skipped: 1,
      failed: [{ email: 'x@test.com', error: 'nope', queueId: 'q' }],
    });
  });

  it('rejects missing or wrong CRON_SECRET bearer tokens', async () => {
    expect((await call()).status).toBe(401);
    expect((await call('Bearer wrong')).status).toBe(401);
    expect(processDraftReminderBatch).not.toHaveBeenCalled();
  });

  it('processes up to the daily pending batch when authorized', async () => {
    countPending.mockResolvedValueOnce(12).mockResolvedValueOnce(1);
    const res = await call('Bearer test-cron-secret');
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      ok: true,
      pendingBefore: 12,
      sent: 10,
      skipped: 1,
      failed: 1,
      pendingAfter: 1,
    });
    expect(processDraftReminderBatch).toHaveBeenCalledOnce();
  });

  it('no-ops cleanly when the queue is empty', async () => {
    countPending.mockResolvedValue(0);
    const res = await call('Bearer test-cron-secret');
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      ok: true,
      pendingBefore: 0,
      sent: 0,
      skipped: 0,
      failed: 0,
      pendingAfter: 0,
    });
    expect(processDraftReminderBatch).not.toHaveBeenCalled();
  });

  it('returns 500 when processing throws', async () => {
    processDraftReminderBatch.mockRejectedValue(new Error('resend down'));
    const res = await call('Bearer test-cron-secret');
    expect(res.status).toBe(500);
    expect(await res.json()).toMatchObject({ ok: false, message: 'resend down' });
  });
});
