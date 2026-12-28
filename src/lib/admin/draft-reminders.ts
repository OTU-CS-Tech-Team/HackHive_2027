// How long after a "finish your application" reminder goes out before the next one
// can, so pressing "Email drafts" twice, or two admins at once, doesn't email the
// same applicants again. Checked on the server (startDraftReminderRun) and shown as
// a countdown on the admin Drafts tab.
export const REMINDER_COOLDOWN_HOURS = 24;
export const REMINDER_COOLDOWN_MS = REMINDER_COOLDOWN_HOURS * 60 * 60 * 1000;

// Resend's free plan allows 100 emails/day. Cap draft reminders at 75 so ~25 stay
// free for applicant confirmation emails and other transactional mail.
export const DRAFT_REMINDER_DAILY_LIMIT = 75;

// Paced individual sends (not resend.batch.send): batch can't carry the CID logo
// attachments the branded shell needs. 150ms stays under Resend's ~10 req/s limit
// and keeps a 75-email cron run well inside a 60s Hobby function.
export const DRAFT_REMINDER_SEND_GAP_MS = 150;

// Written to draft_reminder_queue.error when an admin cancels remaining pending rows.
export const DRAFT_REMINDER_CANCELLED_ERROR = "Cancelled by admin";

export type DraftReminderQueueStatus = "pending" | "sent" | "skipped" | "failed";

export type DraftReminderQueueProgress = {
  runId: string;
  recipients: number;
  pending: number;
  sent: number;
  skipped: number;
  failed: number;
};

// When the next reminder can go out, given when the last one started (null if none
// has gone out yet), in milliseconds since the epoch.
export function nextReminderAt(lastStartedAt: string | null | undefined): number | null {
  return lastStartedAt ? Date.parse(lastStartedAt) + REMINDER_COOLDOWN_MS : null;
}

// How many calendar days of cron (after today) are needed for the remaining pending rows.
export function remainingReminderDays(pending: number, dailyLimit = DRAFT_REMINDER_DAILY_LIMIT): number {
  if (pending <= 0) return 0;
  return Math.ceil(pending / dailyLimit);
}

export function summarizeQueueProgress(progress: DraftReminderQueueProgress) {
  const { pending, sent, skipped, failed, recipients } = progress;
  const laterDays = remainingReminderDays(pending);
  return { pending, sent, skipped, failed, recipients, laterDays, active: pending > 0 };
}
