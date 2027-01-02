"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { loadAllByKeyset } from "@/lib/admin/applicants";
import { processWaveEmailBatch } from "@/lib/admin/wave-email-send";
import { WAVE_EMAIL_BATCH, WAVE_EMAIL_DAILY_LIMIT, type WaveEmailStoppedReason } from "@/lib/admin/wave-emails";
import { waveEmailStore } from "@/lib/admin/wave-email-store";
import type { Decision } from "@/lib/application/decision-email";
import { loadStagedDecisions } from "@/lib/decisions/staged";
import { reconcileDriveCopies } from "@/lib/indemnification/drive-mirror";
import { compareForReview, displayTier, type HiveScore } from "@/lib/hive/view";
import { loadOutcomes } from "@/lib/review/summary";
import { createClient } from "@/lib/supabase/server";
import type { ActionResult } from "../actions";

// Decisions are staged first and only reach applicants when a wave is released.
// Staging emails nobody; release_wave() (SQL) is the only thing that changes
// applications.decision from here, and sendWaveEmails sends what a wave owes
// under the shared UTC-day budget (rest wait for the daily cron).

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DECISIONS: readonly string[] = ["accepted", "waitlisted", "rejected"];
const LABELS: Record<Decision, string> = { accepted: "Accept", waitlisted: "Waitlist", rejected: "Reject" };

// RLS (is_admin) is what actually guards these; this just gives a clear error.
async function requireAdmin() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const { data } = user
    ? await supabase.from("admin_users").select("user_id").eq("user_id", user.id).maybeSingle()
    : { data: null };
  if (!user || !data) throw new Error("Admins only");
  return { supabase, user };
}

/** Stages a decision for the next wave, or unstages with null. Emails nobody. */
export async function stageDecision(id: string, decision: Decision | null): Promise<ActionResult> {
  const { supabase, user } = await requireAdmin();
  if (typeof id !== "string" || !UUID.test(id) || (decision !== null && !DECISIONS.includes(decision))) {
    return { ok: false, message: "Pick a decision." };
  }
  const unstage = () => supabase.from("staged_decisions").delete().eq("application_id", id);

  if (decision === null) {
    const { error } = await unstage();
    if (error) return { ok: false, message: error.message };
    revalidatePath("/admin", "layout");
    return { ok: true, message: "Unstaged. Nothing was sent." };
  }

  const { data: applicant, error: lookupError } = await supabase.from("applications").select("status, decision").eq("id", id).maybeSingle();
  if (lookupError) return { ok: false, message: lookupError.message };
  if (applicant?.status !== "submitted") return { ok: false, message: "Only submitted applications can get a decision." };

  if (applicant.decision === decision) {
    const { error } = await unstage();
    if (error) return { ok: false, message: error.message };
    revalidatePath("/admin", "layout");
    return { ok: true, message: "They already have that decision. Nothing is staged." };
  }

  const { error } = await supabase
    .from("staged_decisions")
    // staged_at is stamped by the database (one clock for the release cutoff).
    .upsert({ application_id: id, decision, staged_by: user.id }, { onConflict: "application_id" });
  if (error) return { ok: false, message: error.message };
  revalidatePath("/admin", "layout");
  return { ok: true, message: `Staged: ${LABELS[decision]}. It goes out with the next wave.` };
}

export type ReleaseResult = ActionResult & { waveId?: number; released?: number };

/**
 * Releases the staged decisions (rejections only on the final wave) as one wave.
 * `stagedBefore` is the newest staged_at the admin saw when they confirmed, so
 * anything staged or changed after that waits for the next wave instead of
 * being emailed unseen. Emails go out with sendWaveEmails.
 */
export async function releaseWave(includeRejections: boolean, stagedBefore: string): Promise<ReleaseResult> {
  const { supabase } = await requireAdmin();
  if (typeof includeRejections !== "boolean") return { ok: false, message: "Choose whether this is the final wave." };
  if (typeof stagedBefore !== "string" || Number.isNaN(Date.parse(stagedBefore))) {
    return { ok: false, message: "Refresh the page and try again." };
  }

  const { data, error } = await supabase.rpc("release_wave", { p_include_rejections: includeRejections, p_staged_before: stagedBefore });
  if (error) {
    if (error.message.includes("Nothing to release")) return { ok: false, message: "Nothing is staged to release." };
    if (error.message.includes("Emails are still sending")) {
      return { ok: false, message: "Emails from an earlier wave are still sending. Try again in a minute. Nothing was changed." };
    }
    if (error.message.includes("Admins only")) return { ok: false, message: "Admins only." };
    return { ok: false, message: `The wave wasn't released (${error.message}). Nothing was changed.` };
  }
  revalidatePath("/admin", "layout");
  const row = (Array.isArray(data) ? data[0] : data) as { wave_id: number; released: number } | null;
  if (!row) return { ok: false, message: "The wave wasn't released. Refresh the page and try again." };
  const released = Number(row.released);
  const todayCap = Math.min(released, WAVE_EMAIL_DAILY_LIMIT);
  const overflow = Math.max(0, released - WAVE_EMAIL_DAILY_LIMIT);
  const message =
    overflow > 0
      ? `Wave released. Sending up to ${todayCap} today; ${overflow} stay queued for automatic sends after midnight UTC.`
      : "Wave released. Sending emails…";
  return { ok: true, message, waveId: Number(row.wave_id), released };
}

export type SendResult = ActionResult & {
  sent: number;
  failed: number;
  remaining: number;
  stoppedReason?: WaveEmailStoppedReason;
};

/** Sends the next batch of a wave's unsent emails under today's UTC budget. The page
 *  calls it until today's budget is used or nothing is left; the rest go out via cron. */
export async function sendWaveEmails(waveId: number): Promise<SendResult> {
  const { supabase } = await requireAdmin();
  if (!Number.isSafeInteger(waveId) || waveId <= 0) {
    return { ok: false, message: "Unknown wave.", sent: 0, failed: 0, remaining: 0 };
  }

  const store = waveEmailStore(supabase);
  try {
    // Wrap claim so Drive mirroring starts alongside the sends for the same batch.
    // includeAmbiguous: admin Retry may force rows the cron skipped as unsafe auto-retries.
    const tracking = {
      ...store,
      async claimForWave(id: number, limit: number, includeAmbiguous?: boolean) {
        const rows = await store.claimForWave(id, limit, includeAmbiguous);
        // Google Drive keeps accepted hackers' indemnification PDFs. Start alongside
        // the sends (never awaited); after() keeps the function alive until it's done.
        if (rows.length) {
          const driveRows = rows.map((row) => ({ table: "applications" as const, id: row.application_id }));
          const drive = Promise.resolve()
            .then(() => reconcileDriveCopies(driveRows))
            .catch((error) => console.error("Drive mirror failed for wave", waveId, error));
          after(() => drive);
        }
        return rows;
      },
    };

    const result = await processWaveEmailBatch(tracking, {
      waveId,
      limit: WAVE_EMAIL_BATCH,
      includeAmbiguous: true,
    });

    const why = result.failures.length ? ` ${result.failures.map((f) => f.error).join(" ")}` : "";
    let message = `Sent ${result.sent}${result.failed ? `, ${result.failed} failed` : ""}.${why}`;
    if (result.stoppedReason === "budget" || result.stoppedReason === "quota") {
      message =
        result.sent > 0 || result.remaining > 0
          ? `Sent ${result.sent} today. ${result.remaining} queued until after midnight UTC (automatic).${why}`
          : `Today's decision-email budget is used. ${result.remaining} queued until after midnight UTC (automatic).${why}`;
    } else if (result.stoppedReason === "deadline" && result.remaining > 0) {
      message = `Sent ${result.sent}. ${result.remaining} still to send in the next batch.${why}`;
    }

    return {
      ok: result.failed === 0,
      message,
      sent: result.sent,
      failed: result.failed,
      remaining: result.remaining,
      stoppedReason: result.stoppedReason,
    };
  } catch (error) {
    return {
      ok: false,
      message: `Couldn't start sending (${error instanceof Error ? error.message : "unknown error"}).`,
      sent: 0,
      failed: 0,
      remaining: -1,
    };
  }
}

type WaitlistRow = { id: string; submitted_at: string | null; hackathons_count: number | null };
const PAGE_SIZE = 1000;

/**
 * Stages accepts for the top `count` waitlisted applicants (anyone already
 * staged is skipped): blind review's waitlist first, in its order, then
 * everyone else by Hive rank.
 */
export async function promoteFromWaitlist(count: number): Promise<ActionResult> {
  const { supabase, user } = await requireAdmin();
  if (!Number.isInteger(count) || count < 1 || count > 500) return { ok: false, message: "Pick a number from 1 to 500." };

  const [waitlisted, staged, scores, outcomes] = await Promise.all([
    loadAllByKeyset<WaitlistRow>((after) => {
      const query = supabase
        .from("applications")
        .select("id, submitted_at, hackathons_count")
        .eq("status", "submitted")
        .eq("decision", "waitlisted")
        .order("id")
        .limit(PAGE_SIZE);
      return after ? query.gt("id", after) : query;
    }),
    loadStagedDecisions(supabase),
    loadAllByKeyset<HiveScore>(
      (after) => {
        const query = supabase.from("hive_scores").select("*").order("application_id").limit(PAGE_SIZE);
        return after ? query.gt("application_id", after) : query;
      },
      { key: "application_id" },
    ),
    loadOutcomes(supabase),
  ]);
  if (!waitlisted.data || !staged.data || !scores.data || !outcomes.data) return { ok: false, message: "Couldn't load the waitlist. Refresh and try again." };

  const stagedIds = new Set(staged.data.map((row) => row.application_id));
  const scoreById = new Map(scores.data.map((score) => [score.application_id, score]));
  const reviewSpot = new Map(
    outcomes.data.filter((row) => row.outcome === "waitlisted" && row.waitlist_position !== null).map((row) => [row.application_id, row.waitlist_position!]),
  );
  const next = waitlisted.data
    .filter((row) => !stagedIds.has(row.id))
    .map((row) => {
      const score = scoreById.get(row.id);
      return { ...row, score, tier: displayTier(score), spot: reviewSpot.get(row.id) ?? null };
    })
    .sort((a, b) => {
      if (a.spot !== null || b.spot !== null) return a.spot === null ? 1 : b.spot === null ? -1 : a.spot - b.spot;
      return compareForReview(a, b);
    })
    .slice(0, count);
  if (!next.length) return { ok: false, message: "Nobody on the waitlist is left to promote." };

  // The database stamps staged_at row by row in this order, so the pool trackers count them in it.
  // ignoreDuplicates: anyone another admin staged in the meantime keeps what was staged for them.
  const rows = next.map((row) => ({ application_id: row.id, decision: "accepted", staged_by: user.id }));
  const { data, error } = await supabase
    .from("staged_decisions")
    .upsert(rows, { onConflict: "application_id", ignoreDuplicates: true })
    .select("application_id");
  if (error) return { ok: false, message: error.message };
  revalidatePath("/admin", "layout");
  const added = data?.length ?? rows.length;
  const short = next.length < count ? ` (only ${next.length} left on the waitlist)` : "";
  const skipped = added < next.length ? ` ${plural(next.length - added, "person")} had just been staged by someone else, so they were left alone.` : "";
  return { ok: true, message: `Staged ${plural(added, "accept")} from the waitlist${short}. They go out with the next wave.${skipped}` };
}

const OUTCOME_ORDER: Record<Decision, number> = { accepted: 0, waitlisted: 1, rejected: 2 };
const NOUNS: Record<Decision, string> = { accepted: "accept", waitlisted: "waitlist", rejected: "rejection" };
const plural = (n: number, word: string) => `${n} ${word === "person" && n !== 1 ? "people" : `${word}${n === 1 ? "" : "s"}`}`;

/**
 * Stages blind review's outcomes (accepted, waitlisted, not accepted) for
 * everyone with no decision and nothing staged. Never overwrites a decision
 * someone staged by hand. Emails nobody: they go out with the next wave.
 */
export async function stageReviewOutcomes(): Promise<ActionResult> {
  const { supabase, user } = await requireAdmin();
  const [outcomes, apps, staged] = await Promise.all([
    loadOutcomes(supabase),
    loadAllByKeyset<{ id: string; decision: Decision | null }>((after) => {
      const query = supabase.from("applications").select("id, decision").eq("status", "submitted").order("id").limit(PAGE_SIZE);
      return after ? query.gt("id", after) : query;
    }),
    loadStagedDecisions(supabase),
  ]);
  if (!outcomes.data || !apps.data || !staged.data) return { ok: false, message: "Couldn't load the review results. Refresh and try again." };

  const undecided = new Set(apps.data.filter((app) => !app.decision).map((app) => app.id));
  const stagedIds = new Set(staged.data.map((row) => row.application_id));
  const ready = outcomes.data
    .filter((row) => undecided.has(row.application_id) && !stagedIds.has(row.application_id))
    // Accepts in the order review placed them (so the seat trackers agree), then the waitlist in order, then the rest.
    .toSorted(
      (a, b) =>
        OUTCOME_ORDER[a.outcome] - OUTCOME_ORDER[b.outcome] ||
        (a.waitlist_position ?? 0) - (b.waitlist_position ?? 0) ||
        a.decided_at.localeCompare(b.decided_at),
    );
  if (!ready.length) return { ok: false, message: "Every review outcome already has a decision or is staged." };

  // The database stamps staged_at row by row in this order. ignoreDuplicates: anyone
  // staged by hand in the meantime keeps what was staged for them.
  const rows = ready.map((row) => ({ application_id: row.application_id, decision: row.outcome, staged_by: user.id }));
  const { data, error } = await supabase
    .from("staged_decisions")
    .upsert(rows, { onConflict: "application_id", ignoreDuplicates: true })
    .select("application_id, decision");
  if (error) return { ok: false, message: error.message };
  revalidatePath("/admin", "layout");
  const added = (data as { decision: Decision }[] | null) ?? rows;
  const counts = (["accepted", "waitlisted", "rejected"] as const)
    .map((decision) => plural(added.filter((row) => row.decision === decision).length, NOUNS[decision]))
    .filter((text) => !text.startsWith("0 "));
  if (!counts.length) return { ok: false, message: "Someone else just staged all of them. Nothing changed." };
  return { ok: true, message: `Staged ${counts.join(", ")} from blind review. They go out with the next wave (rejections only on the final one).` };
}
