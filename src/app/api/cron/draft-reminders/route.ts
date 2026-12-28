import { DRAFT_REMINDER_DAILY_LIMIT } from "@/lib/admin/draft-reminders";
import { processDraftReminderBatch } from "@/lib/admin/draft-reminder-queue";
import { draftReminderStore } from "@/lib/admin/draft-reminder-store";
import { createServiceClient } from "@/lib/supabase/server";

// Daily drain of draft_reminder_queue: up to 75 pending reminders per run.
// Secured with CRON_SECRET (Vercel Cron sends Authorization: Bearer <CRON_SECRET>).
export const maxDuration = 60;

function authorized(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const header = request.headers.get("authorization");
  return header === `Bearer ${secret}`;
}

export async function GET(request: Request) {
  if (!authorized(request)) {
    return Response.json({ ok: false, message: "Unauthorized" }, { status: 401 });
  }

  try {
    const store = draftReminderStore(createServiceClient());
    const pendingBefore = await store.countPending();
    if (!pendingBefore) {
      return Response.json({ ok: true, pendingBefore: 0, sent: 0, skipped: 0, failed: 0, pendingAfter: 0 });
    }

    const result = await processDraftReminderBatch(store, { limit: DRAFT_REMINDER_DAILY_LIMIT });
    const pendingAfter = await store.countPending();
    return Response.json({
      ok: true,
      pendingBefore,
      sent: result.sent,
      skipped: result.skipped,
      failed: result.failed.length,
      pendingAfter,
    });
  } catch (error) {
    console.error("draft-reminders cron failed:", error);
    return Response.json(
      { ok: false, message: error instanceof Error ? error.message : "Cron failed" },
      { status: 500 },
    );
  }
}
