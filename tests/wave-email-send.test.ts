import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

import { processWaveEmailBatch, type ClaimedWaveEmail, type WaveEmailStore } from '../src/lib/admin/wave-email-send';
import { WAVE_EMAIL_DAILY_LIMIT, nextUtcDayResetIso, remainingWaveBudget, remainingWaveDays, utcDayStartIso } from '../src/lib/admin/wave-emails';

const appId = (n: number) => `00000000-0000-0000-0000-${String(n).padStart(12, '0')}`;

function row(n: number, extras: Partial<ClaimedWaveEmail> = {}): ClaimedWaveEmail {
  return {
    wave_id: 1,
    application_id: appId(n),
    decision: 'accepted',
    email: `user${n}@test.com`,
    first_name: `User${n}`,
    ...extras,
  };
}

function mockStore(overrides: Partial<WaveEmailStore> = {}): WaveEmailStore & {
  released: { waveId: number; applicationId: string }[];
  sent: string[];
  failed: { id: string; error: string }[];
} {
  const released: { waveId: number; applicationId: string }[] = [];
  const sent: string[] = [];
  const failed: { id: string; error: string }[] = [];
  return {
    released,
    sent,
    failed,
    claimForWave: vi.fn(async () => [] as ClaimedWaveEmail[]),
    claimPending: vi.fn(async () => [] as ClaimedWaveEmail[]),
    releaseClaim: vi.fn(async (waveId, applicationId) => {
      released.push({ waveId, applicationId });
    }),
    recordSent: vi.fn(async (_waveId, applicationId) => {
      sent.push(applicationId);
      return true;
    }),
    recordFailed: vi.fn(async (_waveId, applicationId, error) => {
      failed.push({ id: applicationId, error });
      return true;
    }),
    countUnsent: vi.fn(async () => 0),
    ...overrides,
  };
}

describe('wave email budget helpers', () => {
  it('caps the daily budget at 90 leaving room under Resend’s 100', () => {
    expect(WAVE_EMAIL_DAILY_LIMIT).toBe(90);
    expect(remainingWaveBudget(0)).toBe(90);
    expect(remainingWaveBudget(90)).toBe(0);
    expect(remainingWaveBudget(100)).toBe(0);
  });

  it('counts remaining cron days after today', () => {
    expect(remainingWaveDays(0)).toBe(0);
    expect(remainingWaveDays(1)).toBe(1);
    expect(remainingWaveDays(90)).toBe(1);
    expect(remainingWaveDays(91)).toBe(2);
  });

  it('anchors the UTC day and next reset at midnight UTC', () => {
    const noon = Date.parse('2026-12-30T12:00:00.000Z');
    expect(utcDayStartIso(noon)).toBe('2026-12-30T00:00:00.000Z');
    expect(nextUtcDayResetIso(noon)).toBe('2026-12-31T00:00:00.000Z');
  });
});

describe('processWaveEmailBatch', () => {
  const send = vi.fn();
  const pause = vi.fn(async () => {});

  beforeEach(() => {
    send.mockReset();
    pause.mockReset();
    pause.mockResolvedValue(undefined);
  });

  it('sends claimed rows and records success', async () => {
    const store = mockStore({
      claimForWave: vi.fn().mockResolvedValueOnce([row(1), row(2)]).mockResolvedValueOnce([]),
      countUnsent: vi.fn(async () => 0),
    });
    send.mockResolvedValue({ sent: true });

    const result = await processWaveEmailBatch(store, { waveId: 1, send, pause, gapMs: 0 });

    expect(result).toMatchObject({ sent: 2, failed: 0, remaining: 0 });
    expect(store.sent).toEqual([appId(1), appId(2)]);
    expect(send).toHaveBeenCalledWith(
      expect.objectContaining({ idempotencyKey: `wave-1-${appId(1)}` }),
    );
  });

  it('requeues on daily_quota_exceeded and stops the batch without marking failed', async () => {
    const claimed = [row(1), row(2), row(3)];
    const store = mockStore({
      claimForWave: vi.fn().mockResolvedValueOnce(claimed).mockResolvedValueOnce([]),
      countUnsent: vi.fn(async () => 2),
    });
    send
      .mockResolvedValueOnce({ sent: true })
      .mockResolvedValueOnce({
        sent: false,
        error: 'Too many requests',
        errorName: 'daily_quota_exceeded',
        statusCode: 429,
      });

    const result = await processWaveEmailBatch(store, { waveId: 1, send, pause, gapMs: 0 });

    expect(result).toMatchObject({ sent: 1, failed: 0, remaining: 2, stoppedReason: 'quota' });
    expect(store.failed).toEqual([]);
    expect(store.released).toEqual([
      { waveId: 1, applicationId: appId(2) },
      { waveId: 1, applicationId: appId(3) },
    ]);
  });

  it('marks permanent failures but keeps going', async () => {
    const store = mockStore({
      claimForWave: vi.fn().mockResolvedValueOnce([row(1), row(2)]).mockResolvedValueOnce([]),
      countUnsent: vi.fn(async () => 0),
    });
    send
      .mockResolvedValueOnce({ sent: false, error: 'bounce', statusCode: 403 })
      .mockResolvedValueOnce({ sent: true });

    const result = await processWaveEmailBatch(store, { waveId: 1, send, pause, gapMs: 0 });

    expect(result).toMatchObject({ sent: 1, failed: 1, remaining: 0 });
    expect(store.failed).toEqual([{ id: appId(1), error: 'bounce' }]);
    expect(store.released).toEqual([]);
  });

  it('reports budget when claim returns nothing but unsent remain', async () => {
    const store = mockStore({
      claimForWave: vi.fn(async () => []),
      countUnsent: vi.fn(async () => 40),
    });

    const result = await processWaveEmailBatch(store, { waveId: 1, send, pause, gapMs: 0 });

    expect(result).toMatchObject({ sent: 0, failed: 0, remaining: 40, stoppedReason: 'budget' });
    expect(send).not.toHaveBeenCalled();
  });

  it('claims across waves when no waveId is given (cron)', async () => {
    const store = mockStore({
      claimPending: vi
        .fn()
        .mockResolvedValueOnce([row(1, { wave_id: 2 }), row(2, { wave_id: 3 })])
        .mockResolvedValueOnce([]),
      countUnsent: vi.fn(async () => 0),
    });
    send.mockResolvedValue({ sent: true });

    const result = await processWaveEmailBatch(store, { send, pause, gapMs: 0, limit: 90 });

    expect(store.claimPending).toHaveBeenCalledWith(25);
    expect(result.sent).toBe(2);
    expect(send.mock.calls.map((call) => call[0].idempotencyKey)).toEqual([
      `wave-2-${appId(1)}`,
      `wave-3-${appId(2)}`,
    ]);
  });

  it('keeps claiming batches until the invocation limit is reached', async () => {
    const store = mockStore({
      claimForWave: vi
        .fn()
        .mockResolvedValueOnce([row(1)])
        .mockResolvedValueOnce([row(2)])
        .mockResolvedValueOnce([]),
      countUnsent: vi.fn(async () => 0),
    });
    send.mockResolvedValue({ sent: true });

    const result = await processWaveEmailBatch(store, { waveId: 1, send, pause, gapMs: 0, limit: 2 });

    expect(result.sent).toBe(2);
    expect(store.claimForWave).toHaveBeenCalledTimes(2);
  });
});
