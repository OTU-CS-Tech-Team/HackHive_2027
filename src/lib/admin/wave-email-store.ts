import "server-only";

import type { Decision } from "@/lib/application/decision-email";
import type { ClaimedWaveEmail, WaveEmailStore } from "@/lib/admin/wave-email-send";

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
};

export function waveEmailStore(supabase: WaveEmailSupabase): WaveEmailStore {
  return {
    async claimForWave(waveId, limit) {
      const { data, error } = await supabase.rpc("claim_wave_emails", { p_wave_id: waveId, p_limit: limit });
      if (error) throw new Error(error.message);
      return ((data ?? []) as ClaimRow[]).map((row) => ({
        wave_id: waveId,
        application_id: row.application_id,
        decision: row.decision,
        email: row.email,
        first_name: row.first_name,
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
      }));
    },

    async releaseClaim(waveId, applicationId) {
      const { error } = await supabase.rpc("release_wave_email_claim", {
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
      return (data?.length ?? 0) > 0;
    },

    async recordFailed(waveId, applicationId, errorMessage) {
      const { data, error } = await supabase
        .from("wave_emails")
        .update({ error: errorMessage, claimed_at: null })
        .eq("wave_id", waveId)
        .eq("application_id", applicationId)
        .select("application_id");
      if (error) throw new Error(error.message);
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

/** How many wave emails have been marked sent since the given ISO (UTC day start). */
export async function countWaveEmailsSentSince(supabase: WaveEmailSupabase, sinceIso: string): Promise<number> {
  const { count, error } = await supabase
    .from("wave_emails")
    .select("application_id", { count: "exact", head: true })
    .not("sent_at", "is", null)
    .gte("sent_at", sinceIso);
  if (error) throw new Error(error.message);
  return count ?? 0;
}
