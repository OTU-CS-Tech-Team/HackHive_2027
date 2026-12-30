import "server-only";

import {
  DRAFT_REMINDER_CANCELLED_ERROR,
  type DraftReminderQueueProgress,
  type DraftReminderQueueStatus,
} from "@/lib/admin/draft-reminders";
import {
  registrationWindowFromSettings,
  type ApplicationSnapshot,
  type DraftReminderQueueStore,
  type QueueRow,
} from "@/lib/admin/draft-reminder-queue";

/** Minimal Supabase surface used by the queue helpers (service role or admin session). */
export type DraftReminderSupabase = {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- shared by cookie + service clients
  from: (table: string) => any;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- rpc return shapes vary by function
  rpc: (fn: string, args?: Record<string, unknown>) => any;
};

export function draftReminderStore(supabase: DraftReminderSupabase): DraftReminderQueueStore {
  return {
    async countPending() {
      const { count, error } = await supabase
        .from("draft_reminder_queue")
        .select("id", { count: "exact", head: true })
        .eq("status", "pending");
      if (error) throw new Error(error.message);
      return count ?? 0;
    },

    async countSentSince(sinceIso) {
      // Shared Resend budget: count decision-wave sends and draft reminders together.
      const [drafts, waves] = await Promise.all([
        supabase
          .from("draft_reminder_queue")
          .select("id", { count: "exact", head: true })
          .eq("status", "sent")
          .gte("sent_at", sinceIso),
        supabase
          .from("wave_emails")
          .select("application_id", { count: "exact", head: true })
          .not("sent_at", "is", null)
          .gte("sent_at", sinceIso),
      ]);
      if (drafts.error) throw new Error(drafts.error.message);
      if (waves.error) throw new Error(waves.error.message);
      return (drafts.count ?? 0) + (waves.count ?? 0);
    },

    async claimPending(limit) {
      const { data, error } = await supabase.rpc("claim_draft_reminder_queue_shared", { p_limit: limit });
      if (error) throw new Error(error.message);
      return (data ?? []) as QueueRow[];
    },

    async loadApplications(ids) {
      if (!ids.length) return [];
      const { data, error } = await supabase.from("applications").select("id, email, first_name, status").in("id", ids);
      if (error) throw new Error(error.message);
      return (data ?? []) as ApplicationSnapshot[];
    },

    async loadRegistrationWindow() {
      const { data, error } = await supabase
        .from("reg_settings")
        .select("deadline, applications_open")
        .eq("id", 1)
        .maybeSingle();
      if (error) throw new Error(error.message);
      return registrationWindowFromSettings(data);
    },

    async markQueueRow(id, update) {
      // Only the active worker's pending claim can finalize the row. Cancel and
      // close leave in-flight claimed rows alone, so a cancelled-but-claimed row
      // is still pending here.
      const { data, error } = await supabase
        .from("draft_reminder_queue")
        .update(update)
        .eq("id", id)
        .eq("status", "pending")
        .not("claimed_at", "is", null)
        .select("id");
      if (error) throw new Error(error.message);
      return (data?.length ?? 0) > 0;
    },

    async releaseClaim(id) {
      const { error } = await supabase
        .from("draft_reminder_queue")
        .update({ claimed_at: null })
        .eq("id", id)
        .eq("status", "pending");
      if (error) throw new Error(error.message);
    },

    async skipAllPending(errorMessage) {
      // Leave in-flight claims to the active worker, same as cancel. Stale claims
      // (worker gone) are skipped so a closed window can't keep them queued.
      const staleBefore = new Date(Date.now() - 10 * 60 * 1000).toISOString();
      const { data, error } = await supabase
        .from("draft_reminder_queue")
        .update({
          status: "skipped" satisfies DraftReminderQueueStatus,
          sent_at: new Date().toISOString(),
          error: errorMessage,
          claimed_at: null,
        })
        .eq("status", "pending")
        .or(`claimed_at.is.null,claimed_at.lt.${staleBefore}`)
        .select("id");
      if (error) throw new Error(error.message);
      return data?.length ?? 0;
    },

    async cancelPending(runId) {
      // Leave claimed rows to the active worker so cancel can't race a send mid-flight.
      const { data, error } = await supabase
        .from("draft_reminder_queue")
        .update({
          status: "skipped" satisfies DraftReminderQueueStatus,
          sent_at: new Date().toISOString(),
          error: DRAFT_REMINDER_CANCELLED_ERROR,
          claimed_at: null,
        })
        .eq("run_id", runId)
        .eq("status", "pending")
        .is("claimed_at", null)
        .select("id");
      if (error) throw new Error(error.message);
      return data?.length ?? 0;
    },
  };
}

export async function loadQueueProgress(
  supabase: DraftReminderSupabase,
  runId: string,
  recipients: number,
): Promise<DraftReminderQueueProgress> {
  const { data, error } = await supabase.from("draft_reminder_queue").select("status").eq("run_id", runId);
  if (error) throw new Error(error.message);

  const progress: DraftReminderQueueProgress = {
    runId,
    recipients,
    pending: 0,
    sent: 0,
    skipped: 0,
    failed: 0,
  };
  for (const row of data ?? []) {
    const status = row.status as DraftReminderQueueStatus;
    switch (status) {
      case "pending":
        progress.pending += 1;
        break;
      case "sent":
        progress.sent += 1;
        break;
      case "skipped":
        progress.skipped += 1;
        break;
      case "failed":
        progress.failed += 1;
        break;
      default: {
        const _exhaustive: never = status;
        void _exhaustive;
        break;
      }
    }
  }
  return progress;
}

export async function loadLatestReminderSentAt(supabase: DraftReminderSupabase): Promise<string | null> {
  const { data, error } = await supabase
    .from("draft_reminder_queue")
    .select("sent_at")
    .eq("status", "sent")
    .order("sent_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data?.sent_at ?? null;
}
