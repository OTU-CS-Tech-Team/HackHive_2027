import { RESEND_SHARED_DAILY_LIMIT, remainingSharedDays } from "@/lib/admin/resend-daily-budget";

// Decision-wave emails share Resend's free-plan daily budget with draft reminders.
export const WAVE_EMAIL_DAILY_LIMIT = RESEND_SHARED_DAILY_LIMIT;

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

/** Written to wave_emails.error when a send may have succeeded but wasn't recorded. */
export const WAVE_EMAIL_AMBIGUOUS_ERROR = "Send may have succeeded; confirm before retrying";

export type WaveEmailStoppedReason = "quota" | "budget" | "deadline";

export type WaveEmailSendResult = {
  sent: number;
  failed: number;
  remaining: number;
  stoppedReason?: WaveEmailStoppedReason;
  failures: { email: string; error: string }[];
};

export const remainingWaveDays = remainingSharedDays;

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
