"use client";

import { useReviewAction } from "../applicants/DecisionControls";
import { setRoleDecision, type RoleDecision } from "./actions";

const button =
  "inline-flex min-h-11 items-center justify-center rounded-md border px-4 py-2 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-600 disabled:cursor-not-allowed disabled:opacity-50";
const quietButton =
  "inline-flex min-h-11 items-center rounded-md px-2 text-sm underline underline-offset-2 hover:text-neutral-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-600 disabled:cursor-not-allowed disabled:opacity-50";

const ACTIONS: { decision: RoleDecision; label: string; className: string }[] = [
  { decision: "accepted", label: "Accept", className: "border-neutral-900 bg-neutral-900 text-white hover:bg-neutral-700" },
  { decision: "waitlisted", label: "Waitlist", className: "border-neutral-300 hover:bg-neutral-100" },
  { decision: "rejected", label: "Reject", className: "border-red-300 text-red-700 hover:bg-red-50" },
];

// Saves straight away (no staging or waves like hackers). Must sit inside a
// ReviewNotice, which shows the result.
export function RoleDecisionControls({ id, decision }: { id: string; decision: RoleDecision | null }) {
  const { pending, run } = useReviewAction();
  return (
    <div className="flex flex-wrap items-center gap-2 lg:shrink-0">
      {ACTIONS.filter((action) => action.decision !== decision).map((action) => (
        <button
          key={action.decision}
          type="button"
          disabled={pending}
          onClick={() => run(() => setRoleDecision(id, action.decision))}
          className={`${button} ${action.className}`}
        >
          {action.label}
        </button>
      ))}
      {decision && (
        <button type="button" disabled={pending} onClick={() => run(() => setRoleDecision(id, null))} className={quietButton}>
          Clear decision
        </button>
      )}
    </div>
  );
}
