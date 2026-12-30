import "server-only";

import type { Decision } from "@/lib/application/decision-email";
import type { WaveEmailStore } from "@/lib/admin/wave-email-send";

/** Minimal Supabase surface used by wave-email helpers (admin session or service role). */
export type WaveEmailSupabase = {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- shared by cookie + service clients
  from: (table: string) => any;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- rpc return shapes vary by function
  rpc: (fn: string, args?: Record<string, unknown>) => any;
};

type ClaimRow = {
  wave_id?: number;
  application_id: string;
  decision: Decision;
  email: string;
  first_name: string | null;
  attempts?: number;
  ambiguous?: boolean;
};

export function waveEmailStore(supabase: WaveEmailSupabase): WaveEmailStore {
  return {
    async claimForWave(waveId, limit, includeAmbiguous = false) {
      const { data, error } = await supabase.rpc("claim_wave_emails_budgeted", {
        p_wave_id: waveId,
        p_limit: limit,
        p_include_ambiguous: includeAmbiguous,
      });
      if (error) throw new Error(error.message);
      return ((data ?? []) as ClaimRow[]).map((row) => ({
        wave_id: waveId,
        application_id: row.application_id,
        decision: row.decision,
        email: row.email,
        first_name: row.first_name,
        attempts: row.attempts ?? 1,
        ambiguous: Boolean(row.ambiguous),
      }));
    },

    async claimPending(limit) {
      const { data, error } = await supabase.rpc("claim_pending_wave_emails", { p_limit: limit });
      if (error) throw new Error(error.message);
      return ((data ?? []) as ClaimRow[]).map((row) => ({
        wave_id: Number(row.wave_id),
        application_id: row.application_id,
        decision: row.decision,
        email: row.email,
        first_name: row.first_name,
        attempts: row.attempts ?? 1,
        ambiguous: Boolean(row.ambiguous),
      }));
    },

    async releaseClaim(waveId, applicationId) {
      const { error } = await supabase.rpc("release_wave_email_claim", {
        p_wave_id: waveId,
        p_application_id: applicationId,
      });
      if (error) throw new Error(error.message);
    },

    async ensureDispatch(waveId, applicationId) {
      const { error } = await supabase.rpc("ensure_wave_email_dispatch", {
        p_wave_id: waveId,
        p_application_id: applicationId,
      });
      if (error) throw new Error(error.message);
    },

    async markAmbiguous(waveId, applicationId) {
      const { error } = await supabase.rpc("mark_wave_email_ambiguous", {
        p_wave_id: waveId,
        p_application_id: applicationId,
      });
      if (error) throw new Error(error.message);
    },

    async recordSent(waveId, applicationId, sentAt) {
      const { data, error } = await supabase
        .from("wave_emails")
        .update({ sent_at: sentAt, error: null, claimed_at: null })
        .eq("wave_id", waveId)
        .eq("application_id", applicationId)
        .select("application_id");
      if (error) throw new Error(error.message);
      if ((data?.length ?? 0) < 1) return false;
      const { error: clearError } = await supabase.rpc("clear_wave_email_dispatch", {
        p_wave_id: waveId,
        p_application_id: applicationId,
      });
      if (clearError) throw new Error(clearError.message);
      return true;
    },

    async recordFailed(waveId, applicationId, errorMessage) {
      const { data, error } = await supabase
        .from("wave_emails")
        .update({ error: errorMessage, claimed_at: null })
        .eq("wave_id", waveId)
        .eq("application_id", applicationId)
        .select("application_id");
      if (error) throw new Error(error.message);
      // Drop a non-ambiguous dispatch clock so a later retry is fresh, but keep
      // ambiguous_at so a failed admin Retry cannot fall back into the cron.
      // claimed_at is already null, so release will not refund attempts.
      const { error: releaseError } = await supabase.rpc("release_wave_email_claim", {
        p_wave_id: waveId,
        p_application_id: applicationId,
      });
      if (releaseError) throw new Error(releaseError.message);
      return (data?.length ?? 0) > 0;
    },

    async countUnsent(waveId) {
      let query = supabase.from("wave_emails").select("application_id", { count: "exact", head: true });
      if (waveId !== undefined) query = query.eq("wave_id", waveId);
      const { count, error } = await query.is("sent_at", null);
      if (error) throw new Error(error.message);
      return count ?? 0;
    },
  };
}
