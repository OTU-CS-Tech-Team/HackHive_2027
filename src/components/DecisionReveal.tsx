"use client";

import Link from "next/link";
import { CalendarDays, Mail, PartyPopper } from "lucide-react";
import { useState, useSyncExternalStore, useTransition, type ReactNode } from "react";
import { respondToInvite } from "@/app/actions/rsvp";
import { StatusBadge, Tracker, trackerSteps } from "@/components/application-status-parts";
import type { Rsvp } from "@/lib/application/schema";
import { formatDateTime, formatDay } from "@/lib/time";
import { burstConfetti } from "@/lib/confetti";
import { EVENT_DATE_LABEL } from "@/lib/event-dates";

// A released decision on the hacker's status card. It starts sealed ("Your
// decision is here"), opens with a little ceremony (confetti for accepts),
// and for accepts it's where they RSVP: "I'm coming" unlocks the dashboard,
// "I can't make it" gives the seat back. Whether they've opened it is kept in
// this browser only; anyone who has RSVP'd has obviously opened it.

type Decision = "accepted" | "waitlisted" | "rejected";

const primary =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-neutral-900 px-4 py-2 text-sm font-medium text-white hover:bg-neutral-800 disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-600";
const secondary =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-neutral-300 bg-white px-4 py-2 text-sm font-medium text-neutral-900 transition-colors hover:border-neutral-900 disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-600";
const quiet =
  "rounded text-sm font-medium text-neutral-600 underline decoration-neutral-300 underline-offset-2 hover:text-neutral-900 hover:decoration-neutral-900 disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-600";
const reveal = "motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-2 motion-safe:duration-500";

// Opened state, per application and decision, so a later decision (say,
// waitlisted then accepted) arrives sealed again.
const OPENED = "hackhive:decision-opened";
const openedKey = (id: string, decision: Decision) => `${OPENED}:${id}:${decision}`;
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

function readOpened(key: string) {
  try {
    return window.localStorage.getItem(key) === "1";
  } catch {
    return false;
  }
}

function markOpened(key: string) {
  try {
    window.localStorage.setItem(key, "1");
  } catch {
    // Private mode: it just opens sealed again next time.
  }
  listeners.forEach((listener) => listener());
}

const LETTERS: Record<Decision, { headline: (name: string | null) => string; paragraphs: ReactNode[] }> = {
  accepted: {
    headline: (name) => (name ? `You're in, ${name}! 🎉` : "You're in! 🎉"),
    paragraphs: [
      "Thank you for applying to HackHive 2027. We read every application this year, and yours in particular stood out.",
      <>
        We&apos;re thrilled to invite you to join us as a hacker on{" "}
        <strong className="font-semibold text-neutral-900">
          {EVENT_DATE_LABEL} at Ontario Tech University
        </strong>
        , and we can&apos;t wait to see what you build.
      </>,
      "Once you confirm your spot, you'll get access to your personalized hacker dashboard.",
    ],
  },
  waitlisted: {
    headline: () => "You're on the waitlist",
    paragraphs: [
      "Thank you for applying to HackHive 2027. We had far more great applications than seats this year, and we'd love to make room for you.",
      "You're on our waitlist. Spots open up as people confirm, so keep an eye on your inbox: we'll email you the moment one is yours.",
    ],
  },
  rejected: {
    headline: () => "Thank you for applying",
    paragraphs: [
      "Thank you for applying to HackHive 2027 and for the time you put into your application. We had far more great applications than seats this year, and we couldn't offer you a spot.",
      "We hope you'll keep building and apply again. We'd love to see you at a future HackHive.",
    ],
  },
};

export function DecisionCard({
  applicationId,
  decision,
  firstName,
  submittedAt,
  rsvp,
  rsvpDeadline,
  files,
}: {
  applicationId: string;
  decision: Decision;
  firstName: string | null;
  submittedAt: string | null;
  rsvp: Rsvp | null;
  rsvpDeadline: string | null;
  files: ReactNode;
}) {
  const key = openedKey(applicationId, decision);
  const openedHere = useSyncExternalStore(subscribe, () => readOpened(key), () => false);
  const [justOpened, setJustOpened] = useState(false);
  const opened = openedHere || justOpened || rsvp !== null;

  function open() {
    setJustOpened(true);
    markOpened(key);
    if (decision === "accepted") burstConfetti();
  }

  if (!opened) {
    return (
      <section className="rounded-xl border border-neutral-200 bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-semibold tracking-wide text-neutral-500 uppercase">HackHive 2027 application</p>
            <h3 className="mt-1 text-xl font-bold text-neutral-900">Your decision is here</h3>
            <p className="mt-1 max-w-prose text-neutral-600">We&apos;ve made a decision on your application. Open it whenever you&apos;re ready.</p>
          </div>
          <span className="inline-flex shrink-0 rounded-full bg-amber-100 px-3 py-1 text-sm font-medium text-amber-900">Decision ready</span>
        </div>

        <div className="mt-6 border-t border-neutral-100 pt-6">
          <Tracker
            steps={[
              { label: "Started", detail: "Answers saved", state: "done" },
              { label: "Submitted", detail: submittedAt ? formatDay(submittedAt) : "", state: "done" },
              { label: "Decision", detail: "Your decision is here", state: "current" },
            ]}
          />
        </div>

        <div className="mt-6 border-t border-neutral-100 pt-6">
          <button type="button" onClick={open} className={primary}>
            <Mail className="size-4" aria-hidden />
            Open your decision
          </button>
        </div>
      </section>
    );
  }

  const letter = LETTERS[decision];
  return (
    <section className="rounded-xl border border-neutral-200 bg-white p-6 shadow-sm">
      <div className={`flex flex-wrap items-start justify-between gap-3 ${justOpened ? reveal : ""}`}>
        <div className="min-w-0">
          <p className="text-xs font-semibold tracking-wide text-neutral-500 uppercase">HackHive 2027 application</p>
          <h3 className="mt-1 text-xl font-bold text-neutral-900">{letter.headline(firstName)}</h3>
        </div>
        <StatusBadge status={decision} />
      </div>

      <div className={`mt-4 max-w-prose space-y-3 text-neutral-700 ${justOpened ? `${reveal} motion-safe:delay-150 motion-safe:fill-mode-backwards` : ""}`}>
        <p>Hi {firstName ?? "there"},</p>
        {letter.paragraphs.map((paragraph, index) => (
          <p key={index}>{paragraph}</p>
        ))}
        <p>
          {decision === "accepted" && (
            <>
              Looking forward to seeing you!
              <br />
            </>
          )}
          <span className="text-neutral-500">The HackHive team</span>
        </p>
      </div>

      {decision === "accepted" && (
        <div className={justOpened ? `${reveal} motion-safe:delay-300 motion-safe:fill-mode-backwards` : undefined}>
          <RsvpPanel initial={rsvp} deadline={rsvpDeadline} />
        </div>
      )}

      <div className="mt-6 border-t border-neutral-100 pt-6">
        <Tracker steps={trackerSteps({ submitted_at: submittedAt }, decision)} />
      </div>

      {files}
    </section>
  );
}

function RsvpPanel({ initial, deadline }: { initial: Rsvp | null; deadline: string | null }) {
  const [answered, setAnswered] = useState<Rsvp | null>(null);
  const [confirmingDecline, setConfirmingDecline] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, startTransition] = useTransition();
  // Read once: the card doesn't need to tick over at the deadline.
  const [now] = useState(() => Date.now());
  const current = answered ?? initial;
  const overdue = !current && deadline !== null && Date.parse(deadline) < now;

  function answer(choice: Rsvp) {
    setMessage(null);
    startTransition(async () => {
      const result = await respondToInvite(choice);
      if (result.rsvp) setAnswered(result.rsvp);
      setConfirmingDecline(false);
      setMessage({ ok: result.ok, text: result.message });
    });
  }

  // The panel itself shows a saved answer, so only problems need saying.
  const status = message && !message.ok && (
    <p role="alert" className="mt-3 text-sm text-red-700">
      {message.text}
    </p>
  );

  const declineConfirm = confirmingDecline && (
    <div role="alertdialog" aria-labelledby="rsvp-decline-title" aria-describedby="rsvp-decline-body" className="mt-4 rounded-lg border border-red-200 bg-red-50 p-4">
      <p id="rsvp-decline-title" className="font-semibold text-red-950">
        Are you sure?
      </p>
      <p id="rsvp-decline-body" className="mt-1 text-sm text-red-900">
        This gives your spot away to someone on the waitlist, and you can&apos;t take it back.
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => answer("declined")}
          disabled={pending}
          className="inline-flex min-h-11 items-center justify-center rounded-lg bg-red-700 px-4 py-2 text-sm font-medium text-white hover:bg-red-800 disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-700"
        >
          {pending ? "Saving…" : "Yes, give up my spot"}
        </button>
        <button type="button" onClick={() => setConfirmingDecline(false)} disabled={pending} className={secondary} autoFocus>
          Keep my spot
        </button>
      </div>
    </div>
  );

  if (current === "declined") {
    return (
      <div className="mt-6 rounded-lg border border-neutral-200 bg-neutral-50 p-4">
        <p className="font-semibold text-neutral-900">You&apos;ve given up your spot</p>
        <p className="mt-1 text-sm text-neutral-600">
          Thanks for letting us know. We&apos;ll offer it to someone on the waitlist. We hope to see you at a future HackHive!
        </p>
        {status}
      </div>
    );
  }

  if (current === "confirmed") {
    return (
      <div className="mt-6 rounded-lg border border-green-200 bg-green-50 p-4">
        <p className="flex items-center gap-2 font-semibold text-green-950">
          <PartyPopper className="size-4" aria-hidden />
          You&apos;re confirmed. See you at HackHive 2027!
        </p>
        <p className="mt-1 text-sm text-green-900">Your full hacker dashboard is unlocked: the schedule, your passport, teammates, hardware and points.</p>
        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
          <Link href="/dashboard?tab=schedule" className={primary}>
            <CalendarDays className="size-4" aria-hidden />
            See the schedule
          </Link>
          {!confirmingDecline && (
            <button type="button" onClick={() => setConfirmingDecline(true)} disabled={pending} className={quiet}>
              I can&apos;t make it anymore
            </button>
          )}
        </div>
        {declineConfirm}
        {status}
      </div>
    );
  }

  return (
    <div className="mt-6 rounded-lg border border-amber-200 bg-amber-50 p-4">
      <p className="font-semibold text-neutral-900">Will you be there?</p>
      <p className="mt-1 text-sm text-neutral-700">
        {overdue ? (
          <>Your RSVP was due {formatDateTime(deadline!)}. If you&apos;re still coming, confirm now.</>
        ) : (
          <>
            {deadline ? <>Confirm your spot by {formatDateTime(deadline)}. </> : <>Confirm your spot to unlock your hacker dashboard. </>}
            Can&apos;t make it? Let us know, so we can offer your spot to someone on the waitlist.
          </>
        )}
      </p>
      {!confirmingDecline && (
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" onClick={() => answer("confirmed")} disabled={pending} className={primary}>
            {pending ? "Saving…" : "I'm coming"}
          </button>
          <button type="button" onClick={() => setConfirmingDecline(true)} disabled={pending} className={secondary}>
            I can&apos;t make it
          </button>
        </div>
      )}
      {declineConfirm}
      {status}
    </div>
  );
}
