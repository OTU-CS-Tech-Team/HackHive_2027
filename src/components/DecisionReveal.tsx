"use client";

import Link from "next/link";
import { CalendarDays, Mail, PartyPopper, RotateCcw } from "lucide-react";
import { useEffect, useId, useRef, useState, useSyncExternalStore, useTransition, type ReactNode } from "react";
import { respondToInvite } from "@/app/actions/rsvp";
import { Tracker, trackerSteps } from "@/components/application-status-parts";
import type { Rsvp } from "@/lib/application/schema";
import { formatDateTime, formatDay } from "@/lib/time";
import { webglAvailable } from "@/components/landing/meadow/quality";
import { LetterContent, type Decision } from "@/components/decision/letters";

// A released decision on the hacker's status card. It starts sealed ("Your
// decision is here"), opens with an animation (src/components/decision: a
// present to unwrap, with the letter inside), and for accepts it's where they RSVP: "I'm coming" unlocks the dashboard,
// "I can't make it" gives the seat back. Once opened it stays open; "Replay
// animation" plays the show again over the top. Whether they've opened it is kept in
// this browser only; anyone who has RSVP'd has obviously opened it.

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

const loadOverlay = () => import("@/components/decision/DecisionOverlay");
type Overlay = Awaited<ReturnType<typeof loadOverlay>>["default"];

// Longer than this to download and they get the letter without the show.
const PATIENCE_MS = 6000;

// WebGL is checked once: each check makes a canvas, and useSyncExternalStore asks on every render.
let webgl: boolean | undefined;
const canPlay = () => !window.matchMedia("(prefers-reduced-motion: reduce)").matches && (webgl ??= webglAvailable());

function subscribeMotion(listener: () => void) {
  const query = window.matchMedia("(prefers-reduced-motion: reduce)");
  query.addEventListener("change", listener);
  return () => query.removeEventListener("change", listener);
}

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
  const playable = useSyncExternalStore(subscribeMotion, canPlay, () => false);
  const [justOpened, setJustOpened] = useState(false);
  // Opened without the animation, so the card itself slides in.
  const [plain, setPlain] = useState(false);
  const [loading, setLoading] = useState(false);
  const [replayFailed, setReplayFailed] = useState(false);
  const [Overlay, setOverlay] = useState<Overlay | null>(null);
  const card = useRef<HTMLElement>(null);
  const headingId = useId();
  const opened = openedHere || justOpened || rsvp !== null;

  // Fetched ahead while the card is sealed, so the show starts on the click.
  useEffect(() => {
    if (readOpened(key) || rsvp !== null || !canPlay()) return;
    const id = setTimeout(() => loadOverlay().catch(() => {}), 1200);
    return () => clearTimeout(id);
  }, [key, rsvp]);

  function markSeen() {
    setJustOpened(true);
    markOpened(key);
  }

  function openPlain() {
    setPlain(true);
    markSeen();
    focusCard();
  }

  // The button they pressed is gone by now, so the focus goes to the letter.
  function focusCard() {
    requestAnimationFrame(() => card.current?.focus({ preventScroll: true }));
  }

  /** Loads the animation and plays it. False if it didn't arrive in time. */
  async function play() {
    setLoading(true);
    const late = new Promise<null>((resolve) => setTimeout(resolve, PATIENCE_MS, null));
    const loaded = await Promise.race([loadOverlay().catch(() => null), late]);
    setLoading(false);
    if (loaded) setOverlay(() => loaded.default);
    return loaded !== null;
  }

  async function open() {
    if (!canPlay() || !(await play())) openPlain();
  }

  // The card stays open underneath, whatever happens to the animation.
  async function replay() {
    setReplayFailed(false);
    if (!(await play())) setReplayFailed(true);
  }

  function close() {
    setOverlay(null);
    focusCard();
  }

  // The wrapper keeps the overlay from counting as a sibling in the page's spacing.
  return (
    <div>
      <section ref={card} tabIndex={-1} aria-labelledby={headingId} className="scroll-mt-24 rounded-xl border border-neutral-200 bg-white p-6 shadow-sm outline-none">
        {opened ? (
          <>
            <OpenedCard {...{ decision, firstName, submittedAt, rsvp, rsvpDeadline, files, headingId }} animate={plain} />
            {playable && (
              <div className="mt-6 border-t border-neutral-100 pt-6">
                <button type="button" onClick={replay} disabled={loading} className={secondary}>
                  <RotateCcw className="size-4" aria-hidden />
                  {loading ? "Loading…" : "Replay animation"}
                </button>
                {replayFailed && (
                  <p role="alert" className="mt-3 text-sm text-red-700">
                    The animation couldn&apos;t load. Check your connection and try again.
                  </p>
                )}
              </div>
            )}
          </>
        ) : (
          <SealedCard submittedAt={submittedAt} headingId={headingId} loading={loading} onOpen={open} />
        )}
      </section>
      {Overlay && <Overlay decision={decision} firstName={firstName} card={card} onOpened={markSeen} onClose={close} />}
    </div>
  );
}

function SealedCard({ submittedAt, headingId, loading, onOpen }: { submittedAt: string | null; headingId: string; loading: boolean; onOpen: () => void }) {
  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-semibold tracking-wide text-neutral-500 uppercase">HackHive 2027 application</p>
          <h3 id={headingId} className="mt-1 text-xl font-bold text-neutral-900">Your decision is here</h3>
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
        <button type="button" onClick={onOpen} disabled={loading} className={primary}>
          <Mail className="size-4" aria-hidden />
          {loading ? "Opening…" : "Open your decision"}
        </button>
      </div>
    </>
  );
}

function OpenedCard({
  decision,
  firstName,
  submittedAt,
  rsvp,
  rsvpDeadline,
  files,
  headingId,
  animate,
}: Omit<Parameters<typeof DecisionCard>[0], "applicationId"> & { headingId: string; animate: boolean }) {
  return (
    <>
      <LetterContent decision={decision} firstName={firstName} headingId={headingId} animate={animate} />

      {decision === "accepted" && (
        <div className={animate ? `${reveal} motion-safe:delay-300 motion-safe:fill-mode-backwards` : undefined}>
          <RsvpPanel initial={rsvp} deadline={rsvpDeadline} />
        </div>
      )}

      <div className="mt-6 border-t border-neutral-100 pt-6">
        <Tracker steps={trackerSteps({ submitted_at: submittedAt }, decision)} />
      </div>

      {files}
    </>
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
