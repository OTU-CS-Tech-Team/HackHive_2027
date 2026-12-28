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
      const { count, error } = await supabase
        .from("draft_reminder_queue")
        .select("id", { count: "exact", head: true })
        .eq("status", "sent")
        .gte("sent_at", sinceIso);
      if (error) throw new Error(error.message);
      return count ?? 0;
    },

    async claimPending(limit) {
      const { data, error } = await supabase.rpc("claim_draft_reminder_queue", { p_limit: limit });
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
      // Only the active worker's pending claim can finalize the row. Cancel leaves
      // claimed rows alone, so a cancelled-but-claimed row is still pending here.
      const { data, error } = await supabase
        .from("draft_reminder_queue")
        .update(update)
        .eq("id", id)
        .eq("status", "pending")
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
      const { data, error } = await supabase
        .from("draft_reminder_queue")
        .update({
          status: "skipped" satisfies DraftReminderQueueStatus,
          sent_at: new Date().toISOString(),
          error: errorMessage,
          claimed_at: null,
        })
        .eq("status", "pending")
        .select("id, run_id");
      if (error) throw new Error(error.message);
      const rows = data ?? [];
      const byRun = new Map<string, number>();
      for (const row of rows) {
        byRun.set(row.run_id, (byRun.get(row.run_id) ?? 0) + 1);
      }
      for (const [runId, skipped] of byRun) {
        const { data: run, error: runError } = await supabase
          .from("draft_reminder_runs")
          .select("skipped")
          .eq("id", runId)
          .maybeSingle();
        if (runError) throw new Error(runError.message);
        if (!run) continue;
        const { error: updateError } = await supabase
          .from("draft_reminder_runs")
          .update({ skipped: run.skipped + skipped })
          .eq("id", runId);
        if (updateError) throw new Error(updateError.message);
      }
      return rows.length;
    },

    async bumpRunCounts(runId, deltas) {
      if (!deltas.sent && !deltas.skipped && !deltas.failed) return;
      const { data: run, error } = await supabase
        .from("draft_reminder_runs")
        .select("sent, failed, skipped")
        .eq("id", runId)
        .maybeSingle();
      if (error) throw new Error(error.message);
      if (!run) return;
      const { error: updateError } = await supabase
        .from("draft_reminder_runs")
        .update({
          sent: run.sent + deltas.sent,
          failed: run.failed + deltas.failed,
          skipped: run.skipped + deltas.skipped,
        })
        .eq("id", runId);
      if (updateError) throw new Error(updateError.message);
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
      const cancelled = data?.length ?? 0;
      if (cancelled) {
        const { data: run, error: runError } = await supabase
          .from("draft_reminder_runs")
          .select("skipped")
          .eq("id", runId)
          .maybeSingle();
        if (runError) throw new Error(runError.message);
        if (run) {
          const { error: updateError } = await supabase
            .from("draft_reminder_runs")
            .update({ skipped: run.skipped + cancelled })
            .eq("id", runId);
          if (updateError) throw new Error(updateError.message);
        }
      }
      return cancelled;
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
