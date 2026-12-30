// Resend's free plan allows 100 emails per UTC day (resets midnight UTC) across
// every send from this app. Decision-wave emails and draft reminders share one
// budget of 90 so ~10 stay free for applicant confirmation emails.
export const RESEND_SHARED_DAILY_LIMIT = 90;

// How many calendar days of cron (after today) are needed for the remaining rows.
export function remainingSharedDays(pending: number, dailyLimit = RESEND_SHARED_DAILY_LIMIT): number {
  if (pending <= 0) return 0;
  return Math.ceil(pending / dailyLimit);
}
