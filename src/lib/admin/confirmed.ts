import "server-only";

import { loadAllByKeyset } from "@/lib/admin/applicants";
import type { requireAdmin } from "@/lib/admin/require-admin";
import type { Rsvp } from "@/lib/application/schema";

// The Confirmed Hackers page and its CSV: every accepted hacker and where
// their RSVP stands. Admins only (RLS on applications).

type Session = Awaited<ReturnType<typeof requireAdmin>>;

export type AcceptedHacker = {
  id: string;
  email: string;
  first_name: string | null;
  last_name: string | null;
  preferred_name: string | null;
  university: string | null;
  rsvp: Rsvp | null;
  rsvp_at: string | null;
  rsvp_deadline: string | null;
};

const COLUMNS = "id, email, first_name, last_name, preferred_name, university, rsvp, rsvp_at, rsvp_deadline";
const PAGE_SIZE = 1000;

/** pending: not answered, deadline not passed. overdue: not answered, deadline passed. */
export const RSVP_STATES = ["confirmed", "pending", "overdue", "declined"] as const;
export type RsvpState = (typeof RSVP_STATES)[number];
export const isRsvpState = (value: unknown): value is RsvpState => typeof value === "string" && (RSVP_STATES as readonly string[]).includes(value);

export const RSVP_LABELS: Record<RsvpState, string> = {
  confirmed: "Confirmed",
  pending: "Not answered",
  overdue: "Overdue",
  declined: "Declined",
};

export function rsvpState(hacker: Pick<AcceptedHacker, "rsvp" | "rsvp_deadline">, now: number): RsvpState {
  if (hacker.rsvp) return hacker.rsvp;
  return hacker.rsvp_deadline && Date.parse(hacker.rsvp_deadline) < now ? "overdue" : "pending";
}

export const hackerName = (hacker: Pick<AcceptedHacker, "first_name" | "last_name" | "preferred_name">) =>
  [hacker.preferred_name?.trim() || hacker.first_name, hacker.last_name].filter(Boolean).join(" ");

/** Applicants list filtered to this person — there is no /admin/applicants/[id] page. */
export function applicantSearchHref(
  hacker: Pick<AcceptedHacker, "email" | "first_name" | "last_name" | "preferred_name">,
): string | null {
  const q = hacker.email.trim() || hackerName(hacker).trim();
  if (!q) return null;
  return `/admin/applicants?q=${encodeURIComponent(q)}`;
}

export function countStates(hackers: readonly AcceptedHacker[], now: number): Record<RsvpState, number> {
  const counts: Record<RsvpState, number> = { confirmed: 0, pending: 0, overdue: 0, declined: 0 };
  for (const hacker of hackers) counts[rsvpState(hacker, now)]++;
  return counts;
}

export function matchesSearch(hacker: AcceptedHacker, query: string) {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  return [hackerName(hacker), hacker.email, hacker.university].some((value) => value?.toLowerCase().includes(q));
}

// Confirmed first, then who still owes an answer (soonest deadline first), then declined; by name within each.
const ORDER: Record<RsvpState, number> = { confirmed: 0, overdue: 1, pending: 2, declined: 3 };
export function sortHackers(hackers: readonly AcceptedHacker[], now: number) {
  return hackers.toSorted(
    (a, b) =>
      ORDER[rsvpState(a, now)] - ORDER[rsvpState(b, now)] ||
      (a.rsvp_deadline ?? "").localeCompare(b.rsvp_deadline ?? "") ||
      hackerName(a).localeCompare(hackerName(b)) ||
      a.id.localeCompare(b.id),
  );
}

/** One CSV row per hacker. */
export function csvRows(hackers: readonly AcceptedHacker[], now: number) {
  return hackers.map((hacker) => ({
    name: hackerName(hacker),
    email: hacker.email,
    school: hacker.university,
    rsvp: RSVP_LABELS[rsvpState(hacker, now)],
    answered_at: hacker.rsvp_at,
    deadline: hacker.rsvp_deadline,
  }));
}

export function loadAcceptedHackers(session: Session) {
  return loadAllByKeyset<AcceptedHacker>((after) => {
    const query = session
      .from("applications")
      .select(COLUMNS)
      .eq("status", "submitted")
      .eq("decision", "accepted")
      .order("id")
      .limit(PAGE_SIZE);
    return after ? query.gt("id", after) : query;
  });
}
