import "server-only";

import { isRetryableSendError } from "@/lib/admin/draft-reminders";
import {
  WAVE_EMAIL_BATCH,
  WAVE_EMAIL_DEADLINE_MS,
  WAVE_EMAIL_SEND_GAP_MS,
  type WaveEmailSendResult,
  type WaveEmailStoppedReason,
} from "@/lib/admin/wave-emails";
import { sendDecisionEmail, type Decision } from "@/lib/application/decision-email";

export type ClaimedWaveEmail = {
  wave_id: number;
  application_id: string;
  decision: Decision;
  email: string;
  first_name: string | null;
};

export type WaveEmailStore = {
  claimForWave: (waveId: number, limit: number) => Promise<ClaimedWaveEmail[]>;
  claimPending: (limit: number) => Promise<ClaimedWaveEmail[]>;
  releaseClaim: (waveId: number, applicationId: string) => Promise<void>;
  recordSent: (waveId: number, applicationId: string, sentAt: string) => Promise<boolean>;
  recordFailed: (waveId: number, applicationId: string, error: string) => Promise<boolean>;
  countUnsent: (waveId?: number) => Promise<number>;
};

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

function idempotencyKey(waveId: number, applicationId: string) {
  return `wave-${waveId}-${applicationId}`;
}

async function releaseAll(store: WaveEmailStore, rows: ClaimedWaveEmail[]) {
  for (const row of rows) {
    await store.releaseClaim(row.wave_id, row.application_id);
  }
}

/**
 * Sends wave emails in small claims until `limit`, the UTC-day budget, a quota 429,
 * or the function deadline says stop. A daily_quota_exceeded (or other retryable)
 * failure releases the claim with an attempt refund — the row stays unsent.
 */
export async function processWaveEmailBatch(
  store: WaveEmailStore,
  {
    waveId,
    limit = WAVE_EMAIL_BATCH,
    gapMs = WAVE_EMAIL_SEND_GAP_MS,
    deadlineMs = WAVE_EMAIL_DEADLINE_MS,
    send = sendDecisionEmail,
    pause = sleep,
    clock = Date.now,
  }: {
    waveId?: number;
    limit?: number;
    gapMs?: number;
    deadlineMs?: number;
    send?: typeof sendDecisionEmail;
    pause?: (ms: number) => Promise<void>;
    clock?: () => number;
  } = {},
): Promise<WaveEmailSendResult> {
  const started = clock();
  let sent = 0;
  let failed = 0;
  const failures: WaveEmailSendResult["failures"] = [];
  let stoppedReason: WaveEmailStoppedReason | undefined;
  let lastStart = 0;
  let claimedAnything = false;

  while (sent + failed < limit) {
    if (clock() - started > deadlineMs) {
      stoppedReason = "deadline";
      break;
    }

    const claimLimit = Math.min(WAVE_EMAIL_BATCH, limit - sent - failed);
    const claimed =
      waveId !== undefined ? await store.claimForWave(waveId, claimLimit) : await store.claimPending(claimLimit);

    if (!claimed.length) {
      const remaining = await store.countUnsent(waveId);
      if (remaining > 0 && !stoppedReason) stoppedReason = "budget";
      break;
    }
    claimedAnything = true;

    let stopBatch = false;
    for (let index = 0; index < claimed.length; index++) {
      const row = claimed[index];
      if (clock() - started > deadlineMs) {
        await releaseAll(store, claimed.slice(index));
        stoppedReason = "deadline";
        stopBatch = true;
        break;
      }

      await pause(Math.max(0, lastStart + gapMs - clock()));
      lastStart = clock();

      const result = await send({
        to: row.email,
        firstName: row.first_name,
        decision: row.decision,
        idempotencyKey: idempotencyKey(row.wave_id, row.application_id),
      });
      const completedAt = new Date(clock()).toISOString();

      if (result.sent) {
        const ok = await store.recordSent(row.wave_id, row.application_id, completedAt);
        if (ok) sent += 1;
        continue;
      }

      const error = result.error ?? "Send failed";
      if (isRetryableSendError({ message: error, name: result.errorName, statusCode: result.statusCode })) {
        await releaseAll(store, claimed.slice(index));
        stoppedReason = "quota";
        stopBatch = true;
        break;
      }

      const ok = await store.recordFailed(row.wave_id, row.application_id, error);
      if (ok) {
        failed += 1;
        failures.push({ email: row.email, error });
      }
    }

    if (stopBatch) break;
  }

  const remaining = await store.countUnsent(waveId);
  if (!claimedAnything && remaining > 0 && !stoppedReason) stoppedReason = "budget";

  return { sent, failed, remaining, stoppedReason, failures };
}
