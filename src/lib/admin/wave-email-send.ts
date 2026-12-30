import "server-only";

import { isRetryableSendError } from "@/lib/admin/draft-reminders";
import {
  WAVE_EMAIL_AMBIGUOUS_ERROR,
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
  attempts: number;
  ambiguous: boolean;
};

export type WaveEmailStore = {
  claimForWave: (waveId: number, limit: number, includeAmbiguous?: boolean) => Promise<ClaimedWaveEmail[]>;
  claimPending: (limit: number) => Promise<ClaimedWaveEmail[]>;
  releaseClaim: (waveId: number, applicationId: string) => Promise<void>;
  /** Starts the idempotency clock — call only when a send is about to be attempted. */
  ensureDispatch: (waveId: number, applicationId: string) => Promise<void>;
  markAmbiguous: (waveId: number, applicationId: string) => Promise<void>;
  recordSent: (waveId: number, applicationId: string, sentAt: string) => Promise<boolean>;
  recordFailed: (waveId: number, applicationId: string, error: string) => Promise<boolean>;
  countUnsent: (waveId?: number) => Promise<number>;
};

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

function idempotencyKey(waveId: number, applicationId: string, attempts: number, ambiguous: boolean) {
  // Same key for automatic retries inside the idempotency window. Admin Retry of an
  // ambiguous row (past that window) uses a distinct key only after the organizer
  // confirmed — never used by cron. `ambiguous` is the value from before claim cleared it.
  if (ambiguous) return `wave-${waveId}-${applicationId}-manual-${attempts}`;
  return `wave-${waveId}-${applicationId}`;
}

async function releaseAll(store: WaveEmailStore, rows: ClaimedWaveEmail[]) {
  for (const row of rows) {
    await store.releaseClaim(row.wave_id, row.application_id);
  }
}

/**
 * Sends wave emails in small claims until `limit`, the shared UTC-day budget, a
 * quota 429, or the function deadline says stop. A send whose outcome is unknown
 * (timeout/network, or success without recording sent_at) is marked ambiguous so
 * cron will not auto-retry it. Never-sent rows released on deadline/quota do not
 * get a dispatch row.
 */
export async function processWaveEmailBatch(
  store: WaveEmailStore,
  {
    waveId,
    limit = WAVE_EMAIL_BATCH,
    includeAmbiguous = false,
    gapMs = WAVE_EMAIL_SEND_GAP_MS,
    deadlineMs = WAVE_EMAIL_DEADLINE_MS,
    send = sendDecisionEmail,
    pause = sleep,
    clock = Date.now,
  }: {
    waveId?: number;
    limit?: number;
    includeAmbiguous?: boolean;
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
      waveId !== undefined
        ? await store.claimForWave(waveId, claimLimit, includeAmbiguous)
        : await store.claimPending(claimLimit);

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
        // Never attempted — release without marking ambiguous.
        await releaseAll(store, claimed.slice(index));
        stoppedReason = "deadline";
        stopBatch = true;
        break;
      }

      await pause(Math.max(0, lastStart + gapMs - clock()));
      lastStart = clock();

      // Idempotency clock starts only when we are about to hit Resend.
      await store.ensureDispatch(row.wave_id, row.application_id);

      let result: Awaited<ReturnType<typeof send>>;
      try {
        result = await send({
          to: row.email,
          firstName: row.first_name,
          decision: row.decision,
          idempotencyKey: idempotencyKey(row.wave_id, row.application_id, row.attempts, row.ambiguous),
        });
      } catch (error) {
        // Unexpected throw after the request may have left the process.
        const message = error instanceof Error ? error.message : "Send failed";
        await store.markAmbiguous(row.wave_id, row.application_id);
        await releaseAll(store, claimed.slice(index + 1));
        failures.push({ email: row.email, error: message });
        stopBatch = true;
        break;
      }
      const completedAt = new Date(clock()).toISOString();

      if (result.sent) {
        try {
          const ok = await store.recordSent(row.wave_id, row.application_id, completedAt);
          if (ok) {
            sent += 1;
            continue;
          }
          await store.markAmbiguous(row.wave_id, row.application_id);
          failures.push({ email: row.email, error: WAVE_EMAIL_AMBIGUOUS_ERROR });
        } catch {
          await store.markAmbiguous(row.wave_id, row.application_id);
          failures.push({ email: row.email, error: WAVE_EMAIL_AMBIGUOUS_ERROR });
        }
        continue;
      }

      const error = result.error ?? "Send failed";
      // Transport/timeout: request may have reached Resend — do not auto-retry.
      if (result.ambiguous) {
        await store.markAmbiguous(row.wave_id, row.application_id);
        await releaseAll(store, claimed.slice(index + 1));
        failures.push({ email: row.email, error });
        stopBatch = true;
        break;
      }

      if (isRetryableSendError({ message: error, name: result.errorName, statusCode: result.statusCode })) {
        // Known provider rejection (429/5xx) — safe to release and retry later.
        // releaseClaim also drops the non-ambiguous dispatch row for this attempt.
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
