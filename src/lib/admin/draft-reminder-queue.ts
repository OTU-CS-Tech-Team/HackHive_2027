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

async function skipClaimedRows(
  store: DraftReminderQueueStore,
  rows: QueueRow[],
  error: string,
  clock: () => number,
): Promise<number> {
  let skipped = 0;
  for (const row of rows) {
    const ok = await store.markQueueRow(row.id, {
      status: "skipped",
      sent_at: new Date(clock()).toISOString(),
      error,
      claimed_at: null,
    });
    if (ok) skipped += 1;
  }
  return skipped;
}

// Sends up to the remaining UTC-day budget of pending reminders. Claim reserves
// that budget in the database so concurrent admin/cron workers can't overshoot 75.
// Rechecks the registration window and applicant status immediately before each
// send, stamps sent_at with the real completion time, and leaves transient
// failures pending for a later attempt.
export async function processDraftReminderBatch(
  store: DraftReminderQueueStore,
  {
    limit = DRAFT_REMINDER_DAILY_LIMIT,
    gapMs = DRAFT_REMINDER_SEND_GAP_MS,
    send = sendDraftReminderEmail,
    pause = sleep,
    clock = Date.now,
  }: {
    limit?: number;
    gapMs?: number;
    send?: typeof sendDraftReminderEmail;
    pause?: (ms: number) => Promise<void>;
    clock?: () => number;
  } = {},
): Promise<QueueProcessResult> {
  let sent = 0;
  let skipped = 0;
  const failed: QueueProcessResult["failed"] = [];
  let stoppedReason: QueueProcessResult["stoppedReason"];
  let sentThisInvocation = 0;

  const windowAtStart = await store.loadRegistrationWindow();
  if (windowAtStart.closed) {
    skipped = await store.skipAllPending("Applications closed");
    return { sent: 0, skipped, failed: [], stoppedReason: "closed" };
  }

  while (sentThisInvocation < limit) {
    const now = clock();
    const sentToday = await store.countSentSince(utcDayStartIso(now));
    const budget = remainingDailyBudget(sentToday);
    const claimLimit = Math.min(limit - sentThisInvocation, DRAFT_REMINDER_DAILY_LIMIT, budget);
    if (claimLimit < 1) {
      stoppedReason = "budget";
      break;
    }

    const claimed = await store.claimPending(claimLimit);
    if (!claimed.length) break;

    let sentAttempt = 0;
    const claimDay = utcDayStartIso(now);

    for (let index = 0; index < claimed.length; index++) {
      const row = claimed[index];
      const window = await store.loadRegistrationWindow();
      if (window.closed) {
        skipped += await skipClaimedRows(store, claimed.slice(index), "Applications closed", clock);
        skipped += await store.skipAllPending("Applications closed");
        return { sent, skipped, failed, stoppedReason: "closed" };
      }

      const [app] = await store.loadApplications([row.application_id]);
      if (!app || app.status !== "draft") {
        const ok = await store.markQueueRow(row.id, {
          status: "skipped",
          sent_at: new Date(clock()).toISOString(),
          error: app ? "Already submitted" : "Application missing",
          claimed_at: null,
        });
        if (ok) skipped += 1;
        continue;
      }

      if (sentAttempt > 0) await pause(gapMs);
      sentAttempt += 1;

      const result = await send(app.email, {
        firstName: app.first_name,
        deadline: window.deadline,
        idempotencyKey: idempotencyKeyForQueueRow(row.id),
      });
      const completedAt = clock();
      const completedIso = new Date(completedAt).toISOString();

      if (result.sent) {
        const ok = await store.markQueueRow(row.id, {
          status: "sent",
          sent_at: completedIso,
          error: null,
          claimed_at: null,
        });
        if (ok) {
          sent += 1;
          sentThisInvocation += 1;
        }
        continue;
      }

      const error = result.error ?? "Unknown error";
      if (isRetryableSendError({ message: error, name: result.errorName, statusCode: result.statusCode })) {
        await store.releaseClaim(row.id);
        for (const remaining of claimed.slice(index + 1)) {
          await store.releaseClaim(remaining.id);
        }
        return { sent, skipped, failed, stoppedReason: "quota" };
      }

      const ok = await store.markQueueRow(row.id, {
        status: "failed",
        sent_at: completedIso,
        error,
        claimed_at: null,
      });
      if (ok) failed.push({ email: app.email, error, queueId: row.id });
    }

    // Recalculate after this claim wave: if the UTC day rolled over, remaining
    // budget is for the new day and another claim is allowed. Otherwise one
    // reserved wave is enough for this invocation.
    if (utcDayStartIso(clock()) === claimDay) break;
  }

  return { sent, skipped, failed, stoppedReason };
}
