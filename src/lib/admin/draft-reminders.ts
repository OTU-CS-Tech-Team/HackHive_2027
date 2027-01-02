import { RESEND_SHARED_DAILY_LIMIT } from "@/lib/admin/resend-daily-budget";

// How long after a "finish your application" reminder goes out before the next one
// can, so pressing "Email drafts" twice, or two admins at once, doesn't email the
// same applicants again. Checked on the server (startDraftReminderRun) and shown as
// a countdown on the admin Drafts tab.
export const REMINDER_COOLDOWN_HOURS = 24;
export const REMINDER_COOLDOWN_MS = REMINDER_COOLDOWN_HOURS * 60 * 60 * 1000;

// Shared with decision-wave emails under Resend's free 100/UTC-day plan (see
// resend-daily-budget.ts). Leaves ~10 for applicant confirmation emails.
export const DRAFT_REMINDER_DAILY_LIMIT = RESEND_SHARED_DAILY_LIMIT;

// Paced individual sends (not resend.batch.send): batch can't carry the CID logo
// attachments the branded shell needs. 150ms stays under Resend's ~10 req/s limit
// and keeps a shared-budget cron run well inside a 60s Hobby function.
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

// Cooldown is measured from the later of the last run's start and its latest send,
// so a multi-day run that just finished can't immediately start another one.
export function cooldownAnchor(startedAt: string | null | undefined, lastSentAt: string | null | undefined): string | null {
  const times = [startedAt, lastSentAt].flatMap((value) => {
    if (!value) return [];
    const ms = Date.parse(value);
    return Number.isNaN(ms) ? [] : [ms];
  });
  if (!times.length) return null;
  return new Date(Math.max(...times)).toISOString();
}

// Start of the current UTC day, matching Resend's free-plan reset.
export function utcDayStartIso(now = Date.now()): string {
  const date = new Date(now);
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate())).toISOString();
}

export function remainingDailyBudget(sentToday: number, dailyLimit = DRAFT_REMINDER_DAILY_LIMIT): number {
  return Math.max(0, dailyLimit - Math.max(0, sentToday));
}

// How many calendar days of cron (after today) are needed for the remaining pending rows.
export function remainingReminderDays(pending: number, dailyLimit = DRAFT_REMINDER_DAILY_LIMIT): number {
  if (pending <= 0) return 0;
  return Math.ceil(pending / dailyLimit);
}

// Same window /apply and submit use: the fixed deadline, the admin switch, and
// the reg_settings deadline. Closed when any of those say applications are done.
export function applicationsAreClosed({
  now = Date.now(),
  applicationDeadlineMs,
  regDeadline,
  applicationsOpen,
}: {
  now?: number;
  applicationDeadlineMs: number;
  regDeadline?: string | null;
  applicationsOpen?: boolean | null;
}): boolean {
  if (applicationsOpen === false) return true;
  const closes = Math.min(applicationDeadlineMs, regDeadline ? Date.parse(regDeadline) : Infinity);
  return closes <= now;
}

export function isRetryableSendError(error: { message?: string | null; name?: string | null; statusCode?: number | null }): boolean {
  const name = (error.name ?? "").toLowerCase();
  const message = (error.message ?? "").toLowerCase();
  const status = error.statusCode ?? null;
  // Quota/rate-limit, 5xx, missing config, and transport errors are transient: leave
  // the row pending. Bounce/validation-style failures are terminal.
  if (status === 429 || (status !== null && status >= 500)) return true;
  if (status === null && (message.includes("fetch") || message.includes("network") || message.includes("timeout") || message.includes("econn"))) {
    return true;
  }
  return (
    name === "daily_quota_exceeded" ||
    name === "rate_limit_exceeded" ||
    name === "monthly_quota_exceeded" ||
    name === "internal_server_error" ||
    name === "application_error" ||
    name === "missing_api_key" ||
    message.includes("daily_quota_exceeded") ||
    message.includes("rate_limit_exceeded") ||
    message.includes("429") ||
    message.includes("resend_api_key is not set") ||
    message.includes("next_public_site_url is not set") ||
    message.includes("failed to send email")
  );
}
