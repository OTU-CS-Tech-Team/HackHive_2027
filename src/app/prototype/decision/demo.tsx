"use client";

// Every decision's opening, with made-up applicants. Dev only (see page.tsx).
// ?decision=accepted|waitlisted|rejected and ?name= pick one directly.
// The timeline is at gsap.getById("decision-reveal") in the console, to seek.

import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { gsap } from "gsap";
import { DecisionCard } from "@/components/DecisionReveal";
import type { Decision } from "@/components/decision/letters";

const DECISIONS: Decision[] = ["accepted", "waitlisted", "rejected"];

export default function DecisionDemo() {
  const params = useSearchParams();
  const [decision, setDecision] = useState<Decision>(() => DECISIONS.find((d) => d === params.get("decision")) ?? "accepted");
  const [name, setName] = useState(params.get("name") ?? "Maya");
  // A new id each time seals the card again.
  const [run, setRun] = useState(0);

  useEffect(() => {
    Object.assign(window, { gsap });
  }, []);

  return (
    <main className="min-h-screen bg-neutral-100 pt-24 pb-16">
      <div className="mx-auto max-w-3xl space-y-6 px-4">
        <div className="flex flex-wrap items-end gap-3">
          {DECISIONS.map((d) => (
            <button
              key={d}
              type="button"
              aria-pressed={d === decision}
              onClick={() => {
                setDecision(d);
                setRun(run + 1);
              }}
              className="min-h-11 rounded-lg border border-neutral-300 bg-white px-4 text-sm font-medium capitalize aria-pressed:border-neutral-900 aria-pressed:bg-neutral-900 aria-pressed:text-white"
            >
              {d}
            </button>
          ))}
          <label className="text-sm">
            Name{" "}
            <input value={name} onChange={(e) => setName(e.target.value)} className="min-h-11 rounded-lg border border-neutral-300 bg-white px-3" />
          </label>
          <button type="button" onClick={() => setRun(run + 1)} className="min-h-11 rounded-lg border border-neutral-300 bg-white px-4 text-sm font-medium">
            Seal it again
          </button>
        </div>
        <DemoCard key={`${decision}-${run}`} decision={decision} name={name} />
      </div>
    </main>
  );
}

function DemoCard({ decision, name }: { decision: Decision; name: string }) {
  const [id] = useState(() => `preview-${Date.now()}`);
  return (
    <DecisionCard
      applicationId={id}
      decision={decision}
      firstName={name.trim() || null}
      submittedAt="2026-12-01T17:00:00Z"
      rsvp={null}
      rsvpDeadline="2027-01-10T04:59:00Z"
      files={null}
    />
  );
}
