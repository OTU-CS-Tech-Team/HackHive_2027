import "server-only";

import {
  DRAFT_REMINDER_CANCELLED_ERROR,
  DRAFT_REMINDER_DAILY_LIMIT,
  DRAFT_REMINDER_SEND_GAP_MS,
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

export type QueueProcessResult = {
  sent: number;
  skipped: number;
  failed: { email: string; error: string; queueId: string }[];
};

type MarkUpdate =
  | { status: "sent"; sent_at: string; error: null; claimed_at: null }
  | { status: "skipped"; sent_at: string; error: string; claimed_at: null }
  | { status: "failed"; sent_at: string; error: string; claimed_at: null };

export type DraftReminderQueueStore = {
  countPending: () => Promise<number>;
  claimPending: (limit: number) => Promise<QueueRow[]>;
  loadApplications: (ids: string[]) => Promise<ApplicationSnapshot[]>;
  loadDeadline: () => Promise<string | null>;
  markQueueRow: (id: string, update: MarkUpdate) => Promise<boolean>;
  bumpRunCounts: (runId: string, deltas: { sent: number; skipped: number; failed: number }) => Promise<void>;
  cancelPending: (runId: string) => Promise<number>;
};

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export function reminderDeadlineIso(regDeadline: string | null | undefined, now = Date.now()): string | null {
  const closes = Math.min(APPLICATION_DEADLINE.getTime(), regDeadline ? Date.parse(regDeadline) : Infinity);
  return closes > now ? new Date(closes).toISOString() : null;
}

export function idempotencyKeyForQueueRow(queueId: string) {
  return `draft-reminder/${queueId}`;
}

// Sends up to `limit` claimed pending reminders. Skips anyone who submitted since
// they were queued. Safe under concurrent cron/admin thanks to claim_draft_reminder_queue
// + Resend idempotency keys + status-conditional updates.
export async function processDraftReminderBatch(
  store: DraftReminderQueueStore,
  {
    limit = DRAFT_REMINDER_DAILY_LIMIT,
    gapMs = DRAFT_REMINDER_SEND_GAP_MS,
    send = sendDraftReminderEmail,
    pause = sleep,
  }: {
    limit?: number;
    gapMs?: number;
    send?: typeof sendDraftReminderEmail;
    pause?: (ms: number) => Promise<void>;
  } = {},
): Promise<QueueProcessResult> {
  const claimed = await store.claimPending(Math.min(limit, DRAFT_REMINDER_DAILY_LIMIT));
  if (!claimed.length) return { sent: 0, skipped: 0, failed: [] };

  const apps = await store.loadApplications(claimed.map((row) => row.application_id));
  const byId = new Map(apps.map((app) => [app.id, app]));
  const deadline = await store.loadDeadline();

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
  for (const row of claimed) {
    const nowIso = new Date().toISOString();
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
    } else {
      const error = result.error ?? "Unknown error";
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
  }

  for (const [runId, deltas] of runDeltas) {
    await store.bumpRunCounts(runId, deltas);
  }

  return { sent, skipped, failed };
}

export async function cancelPendingDraftReminders(store: DraftReminderQueueStore, runId: string) {
  return store.cancelPending(runId);
}

export { DRAFT_REMINDER_CANCELLED_ERROR };
