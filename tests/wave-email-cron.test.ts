import { beforeEach, describe, expect, it, vi } from 'vitest';

const { processWaveEmailBatch, countUnsent, claimPending, createServiceClient, reconcileDriveCopies, afterTasks } = vi.hoisted(
  () => {
    const afterTasks: (() => unknown)[] = [];
    const claimPending = vi.fn();
    return {
      processWaveEmailBatch: vi.fn(async (store: { claimPending: (limit: number) => Promise<unknown> }) => {
        // Mirror production: cron wraps claimPending so Drive starts with the claim.
        await store.claimPending(90);
        return { sent: 10, failed: 1, remaining: 1, failures: [{ email: 'x@test.com', error: 'nope' }] };
      }),
      countUnsent: vi.fn(),
      claimPending,
      createServiceClient: vi.fn(),
      reconcileDriveCopies: vi.fn(),
      afterTasks,
    };
  },
);

vi.mock('server-only', () => ({}));
vi.mock('next/server', () => ({ after: (task: () => unknown) => afterTasks.push(task) }));
vi.mock('@/lib/admin/wave-email-send', () => ({ processWaveEmailBatch }));
vi.mock('@/lib/admin/wave-email-store', () => ({
  waveEmailStore: () => ({ countUnsent, claimPending }),
}));
vi.mock('@/lib/indemnification/drive-mirror', () => ({ reconcileDriveCopies }));
vi.mock('@/lib/supabase/server', () => ({ createServiceClient }));

const { GET } = await import('../src/app/api/cron/wave-emails/route');

function call(auth?: string) {
  return GET(
    new Request('http://localhost/api/cron/wave-emails', {
      headers: auth ? { authorization: auth } : undefined,
    }),
  );
}

describe('GET /api/cron/wave-emails', () => {
  beforeEach(() => {
    process.env.CRON_SECRET = 'test-cron-secret';
    processWaveEmailBatch.mockReset();
    processWaveEmailBatch.mockImplementation(async (store: { claimPending: (limit: number) => Promise<unknown> }) => {
      await store.claimPending(90);
      return { sent: 10, failed: 1, remaining: 1, failures: [{ email: 'x@test.com', error: 'nope' }] };
    });
    countUnsent.mockReset();
    claimPending.mockReset();
    createServiceClient.mockReset();
    createServiceClient.mockReturnValue({});
    reconcileDriveCopies.mockReset().mockResolvedValue({});
    afterTasks.length = 0;
    countUnsent.mockResolvedValue(12);
    claimPending.mockResolvedValue([
      { wave_id: 1, application_id: 'a', decision: 'accepted', email: 'a@test.com', first_name: 'A', attempts: 1, ambiguous: false },
      { wave_id: 1, application_id: 'b', decision: 'waitlisted', email: 'b@test.com', first_name: null, attempts: 1, ambiguous: false },
    ]);
  });

  it('rejects missing or wrong CRON_SECRET bearer tokens', async () => {
    expect((await call()).status).toBe(401);
    expect((await call('Bearer wrong')).status).toBe(401);
    expect(processWaveEmailBatch).not.toHaveBeenCalled();
  });

  it('processes pending wave emails when authorized', async () => {
    countUnsent.mockResolvedValueOnce(12).mockResolvedValueOnce(1);
    const res = await call('Bearer test-cron-secret');
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      ok: true,
      pendingBefore: 12,
      sent: 10,
      failed: 1,
      pendingAfter: 1,
      stoppedReason: null,
    });
    expect(processWaveEmailBatch).toHaveBeenCalledOnce();
  });

  it('reconciles Google Drive copies for claimed cron rows', async () => {
    countUnsent.mockResolvedValueOnce(12).mockResolvedValueOnce(1);
    await call('Bearer test-cron-secret');
    expect(reconcileDriveCopies).toHaveBeenCalledWith([
      { table: 'applications', id: 'a' },
      { table: 'applications', id: 'b' },
    ]);
    expect(afterTasks).toHaveLength(1);
    await afterTasks[0]();
  });

  it('no-ops cleanly when nothing is unsent', async () => {
    countUnsent.mockResolvedValue(0);
    const res = await call('Bearer test-cron-secret');
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      ok: true,
      pendingBefore: 0,
      sent: 0,
      failed: 0,
      pendingAfter: 0,
    });
    expect(processWaveEmailBatch).not.toHaveBeenCalled();
    expect(reconcileDriveCopies).not.toHaveBeenCalled();
  });

  it('returns 500 when processing throws', async () => {
    processWaveEmailBatch.mockRejectedValueOnce(new Error('resend down'));
    const res = await call('Bearer test-cron-secret');
    expect(res.status).toBe(500);
    expect(await res.json()).toMatchObject({ ok: false, message: 'resend down' });
  });
});
