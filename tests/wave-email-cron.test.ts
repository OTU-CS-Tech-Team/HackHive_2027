import { beforeEach, describe, expect, it, vi } from 'vitest';

const { processWaveEmailBatch, countUnsent, createServiceClient } = vi.hoisted(() => ({
  processWaveEmailBatch: vi.fn(),
  countUnsent: vi.fn(),
  createServiceClient: vi.fn(),
}));

vi.mock('server-only', () => ({}));
vi.mock('@/lib/admin/wave-email-send', () => ({ processWaveEmailBatch }));
vi.mock('@/lib/admin/wave-email-store', () => ({
  waveEmailStore: () => ({ countUnsent }),
}));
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
    countUnsent.mockReset();
    createServiceClient.mockReset();
    createServiceClient.mockReturnValue({});
    countUnsent.mockResolvedValue(12);
    processWaveEmailBatch.mockResolvedValue({
      sent: 10,
      failed: 1,
      remaining: 1,
      failures: [{ email: 'x@test.com', error: 'nope' }],
    });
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
  });

  it('returns 500 when processing throws', async () => {
    processWaveEmailBatch.mockRejectedValue(new Error('resend down'));
    const res = await call('Bearer test-cron-secret');
    expect(res.status).toBe(500);
    expect(await res.json()).toMatchObject({ ok: false, message: 'resend down' });
  });
});
