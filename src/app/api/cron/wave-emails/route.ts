import { after } from "next/server";
import { WAVE_EMAIL_DAILY_LIMIT } from "@/lib/admin/wave-emails";
import { processWaveEmailBatch } from "@/lib/admin/wave-email-send";
import { waveEmailStore } from "@/lib/admin/wave-email-store";
import { reconcileDriveCopies } from "@/lib/indemnification/drive-mirror";
import { createServiceClient } from "@/lib/supabase/server";

// Daily drain of unsent wave_emails after midnight UTC (Resend free-plan reset).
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
    const store = waveEmailStore(createServiceClient());
    const pendingBefore = await store.countUnsent();
    if (!pendingBefore) {
      return Response.json({
        ok: true,
        pendingBefore: 0,
        sent: 0,
        failed: 0,
        pendingAfter: 0,
      });
    }

    // Same Drive reconcile as the interactive admin send: accepted hackers get an
    // indemnification copy; anyone moved off accepted has theirs trashed.
    const tracking = {
      ...store,
      async claimPending(limit: number) {
        const rows = await store.claimPending(limit);
        if (rows.length) {
          const driveRows = rows.map((row) => ({ table: "applications" as const, id: row.application_id }));
          const drive = Promise.resolve()
            .then(() => reconcileDriveCopies(driveRows))
            .catch((error) => console.error("Drive mirror failed for wave-emails cron", error));
          after(() => drive);
        }
        return rows;
      },
    };

    const result = await processWaveEmailBatch(tracking, { limit: WAVE_EMAIL_DAILY_LIMIT });
    const pendingAfter = await store.countUnsent();
    return Response.json({
      ok: true,
      pendingBefore,
      sent: result.sent,
      failed: result.failed,
      pendingAfter,
      stoppedReason: result.stoppedReason ?? null,
    });
  } catch (error) {
    console.error("wave-emails cron failed:", error);
    return Response.json(
      { ok: false, message: error instanceof Error ? error.message : "Cron failed" },
      { status: 500 },
    );
  }
}
