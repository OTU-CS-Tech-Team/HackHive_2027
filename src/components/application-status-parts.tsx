import { Check } from "lucide-react";
import type { Application } from "@/lib/application/schema";
import { formatDay } from "@/lib/time";

// The status card's pieces, shared by ApplicationView (server) and the
// decision reveal (client).

export const BADGES = {
  draft: ["Draft", "bg-neutral-100 text-neutral-800"],
  applied: ["Pending review", "bg-blue-100 text-blue-800"],
  accepted: ["Accepted", "bg-green-100 text-green-800"],
  waitlisted: ["Waitlisted", "bg-yellow-100 text-yellow-800"],
  rejected: ["Not accepted", "bg-neutral-200 text-neutral-800"],
} as const;

export type Status = keyof typeof BADGES;

export function applicantStatus(application: Pick<Application, "status" | "decision">): Status {
  return application.status === "draft" ? "draft" : (application.decision ?? "applied");
}

export function StatusBadge({ status }: { status: Status }) {
  const [label, styles] = BADGES[status];
  return <span className={`inline-flex shrink-0 rounded-full px-3 py-1 text-sm font-medium ${styles}`}>{label}</span>;
}

export type Step = { label: string; detail: string; state: "done" | "current" | "upcoming" };

export function trackerSteps(application: Pick<Application, "submitted_at">, status: Status): Step[] {
  const submitted = application.submitted_at ? formatDay(application.submitted_at) : "";
  if (status === "draft") {
    return [
      { label: "Started", detail: "Answers saved", state: "done" },
      { label: "Submit", detail: "Waiting on you", state: "current" },
      { label: "Decision", detail: "By email", state: "upcoming" },
    ];
  }
  if (status === "applied") {
    return [
      { label: "Started", detail: "Answers saved", state: "done" },
      { label: "Submitted", detail: submitted, state: "done" },
      { label: "In review", detail: "Decision by email", state: "current" },
    ];
  }
  return [
    { label: "Started", detail: "Answers saved", state: "done" },
    { label: "Submitted", detail: submitted, state: "done" },
    { label: "Decision", detail: BADGES[status][0], state: "done" },
  ];
}

export function Tracker({ steps }: { steps: Step[] }) {
  return (
    <ol className="grid grid-cols-3 gap-2" aria-label="Application progress">
      {steps.map((step, i) => (
        <li key={step.label} className="flex flex-col gap-2">
          <div className="flex items-center gap-2">
            <span
              className={`flex size-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${
                step.state === "done"
                  ? "bg-neutral-900 text-white"
                  : step.state === "current"
                    ? "border-2 border-amber-500 bg-amber-50 text-amber-900"
                    : "border border-neutral-300 text-neutral-400"
              }`}
              aria-hidden
            >
              {step.state === "done" ? <Check className="size-4" strokeWidth={3} /> : i + 1}
            </span>
            {i < steps.length - 1 && (
              <span className={`h-0.5 flex-1 rounded ${step.state === "done" ? "bg-neutral-900" : "bg-neutral-200"}`} aria-hidden />
            )}
          </div>
          <div>
            <p className={`text-sm font-semibold ${step.state === "upcoming" ? "text-neutral-400" : "text-neutral-900"}`}>
              {step.label}
              <span className="sr-only"> ({step.state === "done" ? "done" : step.state === "current" ? "current step" : "not yet"})</span>
            </p>
            {step.detail && <p className="text-xs text-neutral-500">{step.detail}</p>}
          </div>
        </li>
      ))}
    </ol>
  );
}

