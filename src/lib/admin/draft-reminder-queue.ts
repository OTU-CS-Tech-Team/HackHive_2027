import "server-only";

import {
  DRAFT_REMINDER_DAILY_LIMIT,
  DRAFT_REMINDER_SEND_GAP_MS,
  applicationsAreClosed,
  isRetryableSendError,
  remainingDailyBudget,
  utcDayStartIso,
  type DraftReminderQueueStatus,
} from "@/lib/admin/draft-reminders";
import { APPLICATION_DEADLINE } from "@/lib/constants";
import { sendDraftReminderEmail } from "@/lib/email";

export type QueueRow = {
  id: string;
  run_id: string;
  application_id: string;
  status: DraftReminderQueueStatus;
};

export type ApplicationSnapshot = {
  id: string;
  email: string;
  first_name: string | null;
  status: string;
};

export type RegistrationWindow = {
  deadline: string | null;
  closed: boolean;
};

export type QueueProcessResult = {
  sent: number;
  skipped: number;
  failed: { email: string; error: string; queueId: string }[];
  stoppedReason?: "quota" | "closed" | "budget";
};

type MarkUpdate =
  | { status: "sent"; sent_at: string; error: null; claimed_at: null }
  | { status: "skipped"; sent_at: string; error: string; claimed_at: null }
  | { status: "failed"; sent_at: string; error: string; claimed_at: null };

export type DraftReminderQueueStore = {
  countPending: () => Promise<number>;
  countSentSince: (sinceIso: string) => Promise<number>;
  claimPending: (limit: number) => Promise<QueueRow[]>;
  loadApplications: (ids: string[]) => Promise<ApplicationSnapshot[]>;
  loadRegistrationWindow: () => Promise<RegistrationWindow>;
  markQueueRow: (id: string, update: MarkUpdate) => Promise<boolean>;
  releaseClaim: (id: string) => Promise<void>;
  skipAllPending: (error: string) => Promise<number>;
  bumpRunCounts: (runId: string, deltas: { sent: number; skipped: number; failed: number }) => Promise<void>;
  cancelPending: (runId: string) => Promise<number>;
};

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export function reminderDeadlineIso(regDeadline: string | null | undefined, now = Date.now()): string | null {
  const closes = Math.min(APPLICATION_DEADLINE.getTime(), regDeadline ? Date.parse(regDeadline) : Infinity);
  return closes > now ? new Date(closes).toISOString() : null;
}

export function registrationWindowFromSettings(
  settings: { deadline?: string | null; applications_open?: boolean | null } | null | undefined,
  now = Date.now(),
): RegistrationWindow {
  const closed = applicationsAreClosed({
    now,
    applicationDeadlineMs: APPLICATION_DEADLINE.getTime(),
    regDeadline: settings?.deadline,
    applicationsOpen: settings?.applications_open,
  });
  return {
    deadline: closed ? null : reminderDeadlineIso(settings?.deadline, now),
    closed,
  };
}

export function idempotencyKeyForQueueRow(queueId: string) {
  return `draft-reminder/${queueId}`;
}

// Sends up to the remaining UTC-day budget of pending reminders. Skips anyone who
// submitted since they were queued. Safe under concurrent cron/admin thanks to
// claim_draft_reminder_queue + Resend idempotency keys + status-conditional updates.
export async function processDraftReminderBatch(
  store: DraftReminderQueueStore,
  {
    limit = DRAFT_REMINDER_DAILY_LIMIT,
    gapMs = DRAFT_REMINDER_SEND_GAP_MS,
    send = sendDraftReminderEmail,
    pause = sleep,
    now = Date.now(),
  }: {
    limit?: number;
    gapMs?: number;
    send?: typeof sendDraftReminderEmail;
    pause?: (ms: number) => Promise<void>;
    now?: number;
  } = {},
): Promise<QueueProcessResult> {
  const window = await store.loadRegistrationWindow();
  if (window.closed) {
    const skipped = await store.skipAllPending("Applications closed");
    return { sent: 0, skipped, failed: [], stoppedReason: "closed" };
  }

  const sentToday = await store.countSentSince(utcDayStartIso(now));
  const budget = remainingDailyBudget(sentToday);
  const claimLimit = Math.min(limit, DRAFT_REMINDER_DAILY_LIMIT, budget);
  if (claimLimit < 1) return { sent: 0, skipped: 0, failed: [], stoppedReason: "budget" };

  const claimed = await store.claimPending(claimLimit);
  if (!claimed.length) return { sent: 0, skipped: 0, failed: [] };

  const apps = await store.loadApplications(claimed.map((row) => row.application_id));
  const byId = new Map(apps.map((app) => [app.id, app]));
  const deadline = window.deadline;

  let sent = 0;
  let skipped = 0;
  const failed: QueueProcessResult["failed"] = [];
  const runDeltas = new Map<string, { sent: number; skipped: number; failed: number }>();
  const bump = (runId: string, key: "sent" | "skipped" | "failed") => {
    const current = runDeltas.get(runId) ?? { sent: 0, skipped: 0, failed: 0 };
    current[key] += 1;
    runDeltas.set(runId, current);
  };

  let sentAttempt = 0;
  let stoppedReason: QueueProcessResult["stoppedReason"];

  for (let index = 0; index < claimed.length; index++) {
    const row = claimed[index];
    const nowIso = new Date(now).toISOString();
    const app = byId.get(row.application_id);

    if (!app || app.status !== "draft") {
      const ok = await store.markQueueRow(row.id, {
        status: "skipped",
        sent_at: nowIso,
        error: app ? "Already submitted" : "Application missing",
        claimed_at: null,
      });
      if (ok) {
        skipped += 1;
        bump(row.run_id, "skipped");
      }
      continue;
    }

    if (sentAttempt > 0) await pause(gapMs);
    sentAttempt += 1;

    const result = await send(app.email, {
      firstName: app.first_name,
      deadline,
      idempotencyKey: idempotencyKeyForQueueRow(row.id),
    });

    if (result.sent) {
      const ok = await store.markQueueRow(row.id, {
        status: "sent",
        sent_at: nowIso,
        error: null,
        claimed_at: null,
      });
      if (ok) {
        sent += 1;
        bump(row.run_id, "sent");
      }
      continue;
    }

    const error = result.error ?? "Unknown error";
    if (isRetryableSendError({ message: error, name: result.errorName, statusCode: result.statusCode })) {
      // Leave this row and the rest of the claim pending for a later day.
      await store.releaseClaim(row.id);
      for (const remaining of claimed.slice(index + 1)) {
        await store.releaseClaim(remaining.id);
      }
      stoppedReason = "quota";
      break;
    }

    const ok = await store.markQueueRow(row.id, {
      status: "failed",
      sent_at: nowIso,
      error,
      claimed_at: null,
    });
    if (ok) {
      failed.push({ email: app.email, error, queueId: row.id });
      bump(row.run_id, "failed");
    }
  }

  for (const [runId, deltas] of runDeltas) {
    await store.bumpRunCounts(runId, deltas);
  }

  return { sent, skipped, failed, stoppedReason };
}
