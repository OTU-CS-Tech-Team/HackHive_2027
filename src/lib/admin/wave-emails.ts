// Decision-wave emails under Resend's free plan (100/UTC day, resets midnight UTC).
// Cap wave sends at 90 so ~10 stay free for applicant confirmation emails and other
// transactional mail. Draft reminders keep their own 75/day cap unchanged.
export const WAVE_EMAIL_DAILY_LIMIT = 90;

// Paced individual sends (branded shell needs CID logo attachments; batch can't).
// 550ms stays under Resend's default ~2 req/s and fits ~90 sends in a 60s function
// when split across page-loop batches of 25.
export const WAVE_EMAIL_SEND_GAP_MS = 550;
export const WAVE_EMAIL_BATCH = 25;
// Stop starting new sends well before the page/cron's 60s Hobby limit.
export const WAVE_EMAIL_DEADLINE_MS = 52_000;

// Cron fires shortly after midnight UTC so the day's budget is fresh. A second
// run ~30 minutes later drains anything the first invocation timed out on.
export const WAVE_EMAIL_CRON_UTC_MINUTE = 5;

export type WaveEmailStoppedReason = "quota" | "budget" | "deadline";

export type WaveEmailSendResult = {
  sent: number;
  failed: number;
  remaining: number;
  stoppedReason?: WaveEmailStoppedReason;
  failures: { email: string; error: string }[];
};

// Start of the current UTC day, matching Resend's free-plan reset.
export function utcDayStartIso(now = Date.now()): string {
  const date = new Date(now);
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate())).toISOString();
}

export function remainingWaveBudget(sentToday: number, dailyLimit = WAVE_EMAIL_DAILY_LIMIT): number {
  return Math.max(0, dailyLimit - Math.max(0, sentToday));
}

// How many calendar days of cron (after today) are needed for the remaining unsent rows,
export function remainingWaveDays(pending: number, dailyLimit = WAVE_EMAIL_DAILY_LIMIT): number {
  if (pending <= 0) return 0;
  return Math.ceil(pending / dailyLimit);
}

/** Next midnight UTC (when Resend's daily quota resets), as an ISO string. */
export function nextUtcDayResetIso(now = Date.now()): string {
  const date = new Date(now);
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate() + 1)).toISOString();
}

/** When the next cron drain is expected (midnight UTC + a few minutes). */
export function nextWaveEmailCronIso(now = Date.now()): string {
  const reset = Date.parse(nextUtcDayResetIso(now));
  return new Date(reset + WAVE_EMAIL_CRON_UTC_MINUTE * 60_000).toISOString();
}
