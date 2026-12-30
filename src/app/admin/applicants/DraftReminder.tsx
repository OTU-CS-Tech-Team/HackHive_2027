"use client";

import { useEffect, useRef, useState, type MouseEvent } from "react";
import { Clock, Mail, XCircle } from "lucide-react";
import {
  DRAFT_REMINDER_DAILY_LIMIT,
  REMINDER_COOLDOWN_HOURS,
  remainingReminderDays,
  type DraftReminderQueueProgress,
} from "@/lib/admin/draft-reminders";
import { cancelDraftReminderRun, startDraftReminderRun } from "../actions";

const ring = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-600";
const button = `inline-flex min-h-11 items-center justify-center gap-2 rounded-md px-4 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${ring}`;

type Outcome = {
  sent: number;
  skipped: number;
  pending: number;
  failed: { email: string; error: string }[];
  stopped?: string;
};

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

// "23h 04m 09s", "4m 09s", "9s": the time left on the cooldown.
function countdown(ms: number) {
  const total = Math.ceil(ms / 1000);
  const [h, m, s] = [Math.floor(total / 3600), Math.floor((total % 3600) / 60), total % 60];
  const pad = (n: number) => String(n).padStart(2, "0");
  return h ? `${h}h ${pad(m)}m ${pad(s)}s` : m ? `${m}m ${pad(s)}s` : `${s}s`;
}

// The "remind every draft" box on the Drafts tab. Nothing is sent until the admin
// confirms; then up to 75 go out today and the rest stay queued for the daily cron.
export function DraftReminder({
  ids,
  now,
  cooldown,
  queue,
}: {
  ids: string[];
  now: number; // the server's clock when the page was made
  cooldown: { until: number; label: string } | null;
  queue: DraftReminderQueueProgress | null;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const cancelDialog = useRef<HTMLDialogElement>(null);
  const [sending, setSending] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  // Keep a local snapshot after send/cancel so the banner updates immediately. The
  // server `queue` prop refreshes after revalidatePath without remounting this panel
  // (no changing `key`), so `outcome` — including failed emails — stays visible.
  const [localQueue, setLocalQueue] = useState<DraftReminderQueueProgress | null>(null);
  const serverQueueKey = queue ? `${queue.runId}:${queue.pending}:${queue.sent}:${queue.skipped}:${queue.failed}` : "none";
  const [seenServerQueueKey, setSeenServerQueueKey] = useState(serverQueueKey);
  if (serverQueueKey !== seenServerQueueKey) {
    setSeenServerQueueKey(serverQueueKey);
    setLocalQueue(null);
  }
  const queueState = localQueue ?? queue;
  const [clock, setClock] = useState(now);
  const count = ids.length;
  const activeQueue = queueState && queueState.pending > 0 ? queueState : null;

  // Ticks once a second while there's a cooldown; the page refreshes after a send, so
  // a new one starts counting straight away.
  useEffect(() => {
    if (!cooldown) return;
    const timer = setInterval(() => setClock(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [cooldown]);
  const left = cooldown ? cooldown.until - Math.max(clock, now) : 0;
  const coolingDown = left > 0;
  const blocked = Boolean(activeQueue) || coolingDown || sending || cancelling;

  const ask = () => {
    if (!count || blocked) return;
    dialog.current!.returnValue = "";
    dialog.current!.showModal();
  };

  const askCancel = () => {
    if (!activeQueue || sending || cancelling) return;
    cancelDialog.current!.returnValue = "";
    cancelDialog.current!.showModal();
  };

  const send = async () => {
    setOutcome(null);
    setSending(true);
    try {
      const result = await startDraftReminderRun();
      if (!result.ok) {
        const sent = result.sent ?? 0;
        const pending = result.pending ?? 0;
        setOutcome({
          sent,
          skipped: 0,
          pending,
          failed: [],
          stopped:
            sent > 0 || pending > 0 || (result.queued ?? 0) > 0
              ? result.message
              : `Nothing was sent. ${result.message}`,
        });
        return;
      }
      setOutcome({
        sent: result.sent,
        skipped: result.skipped,
        pending: result.pending,
        failed: result.failed,
      });
      setLocalQueue({
        runId: result.runId,
        recipients: result.queued,
        pending: result.pending,
        sent: result.sent,
        skipped: result.skipped,
        failed: result.failed.length,
      });
    } catch (error) {
      setOutcome({
        sent: 0,
        skipped: 0,
        pending: 0,
        failed: [],
        stopped: `Nothing was sent. ${error instanceof Error ? error.message : "Try again."}`,
      });
    } finally {
      setSending(false);
    }
  };

  const cancel = async () => {
    if (!activeQueue) return;
    setCancelling(true);
    try {
      const result = await cancelDraftReminderRun(activeQueue.runId);
      if (!result.ok) {
        setOutcome({
          sent: activeQueue.sent,
          skipped: activeQueue.skipped,
          pending: activeQueue.pending,
          failed: [],
          stopped: result.message,
        });
        return;
      }
      const remaining = Math.max(0, activeQueue.pending - result.cancelled);
      setLocalQueue({
        ...activeQueue,
        pending: remaining,
        skipped: activeQueue.skipped + result.cancelled,
      });
      setOutcome({
        sent: activeQueue.sent,
        skipped: activeQueue.skipped + result.cancelled,
        pending: remaining,
        failed: [],
        stopped: `Cancelled ${plural(result.cancelled, "queued reminder")}. Claimed sends already in flight may still finish; nothing else will be queued.`,
      });
    } catch (error) {
      setOutcome({
        sent: activeQueue.sent,
        skipped: activeQueue.skipped,
        pending: activeQueue.pending,
        failed: [],
        stopped: error instanceof Error ? error.message : "Couldn't cancel.",
      });
    } finally {
      setCancelling(false);
    }
  };

  const closeOnBackdrop = (event: MouseEvent<HTMLDialogElement>) => {
    if (event.target === event.currentTarget) event.currentTarget.close();
  };

  const good = outcome && !outcome.stopped && outcome.failed.length === 0;
  const todayCap = Math.min(count, DRAFT_REMINDER_DAILY_LIMIT);
  const overflow = Math.max(0, count - DRAFT_REMINDER_DAILY_LIMIT);
  const laterDays = remainingReminderDays(activeQueue?.pending ?? overflow);

  return (
    <section aria-labelledby="draft-reminder-heading" className="mb-4 rounded-lg border border-neutral-200 p-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <h2 id="draft-reminder-heading" className="font-semibold">
            Remind unfinished applicants
          </h2>
          <p className="mt-1 text-sm text-neutral-600">
            Email everyone with a draft a friendly reminder to finish and submit their application. Sends up to{" "}
            {DRAFT_REMINDER_DAILY_LIMIT}/day shared with decision emails automatically.
          </p>
        </div>
        <div className="flex shrink-0 flex-col gap-2 sm:items-end">
          <button
            type="button"
            onClick={ask}
            disabled={!count || blocked}
            className={`${button} bg-neutral-900 text-white hover:bg-neutral-700`}
          >
            {coolingDown || activeQueue ? <Clock className="size-4" aria-hidden /> : <Mail className="size-4" aria-hidden />}
            {sending ? (
              "Sending today’s batch…"
            ) : activeQueue ? (
              <span className="tabular-nums">{plural(activeQueue.pending, "queued")} for later</span>
            ) : coolingDown ? (
              <span className="tabular-nums">Available in {countdown(left)}</span>
            ) : count ? (
              `Email ${plural(count, "draft")}`
            ) : (
              "No drafts to email"
            )}
          </button>
          {activeQueue && (
            <button
              type="button"
              onClick={askCancel}
              disabled={cancelling || sending}
              className={`${button} border border-neutral-300 hover:bg-neutral-100`}
            >
              <XCircle className="size-4" aria-hidden />
              {cancelling ? "Cancelling…" : "Cancel queued send"}
            </button>
          )}
        </div>
      </div>

      {activeQueue && (
        <p className="mt-3 rounded-md border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950">
          Queue in progress: {activeQueue.sent} sent · {activeQueue.pending} queued for upcoming day
          {activeQueue.pending === 1 ? "" : "s"}
          {laterDays > 0 && ` (~${laterDays} more day${laterDays === 1 ? "" : "s"})`}
          {activeQueue.skipped > 0 && ` · ${activeQueue.skipped} skipped`}
          {activeQueue.failed > 0 && ` · ${activeQueue.failed} failed`}. The daily job sends the next{" "}
          {DRAFT_REMINDER_DAILY_LIMIT} automatically. Start a new run only after this one finishes or you cancel it.
        </p>
      )}

      {coolingDown && cooldown && !activeQueue && (
        <p className="mt-3 rounded-md border border-neutral-200 bg-neutral-50 px-4 py-3 text-sm text-neutral-700">
          Reminders can go out once every {REMINDER_COOLDOWN_HOURS} hours, so nobody gets the same email twice. The next one can go out on{" "}
          <span className="font-medium">{cooldown.label}</span>.
        </p>
      )}

      <div role="status" className="empty:hidden">
        {sending && (
          <div className="mt-4">
            <div className="mb-1 flex justify-between text-sm">
              <span>Queuing drafts and sending today’s batch… keep this page open.</span>
              <span className="tabular-nums text-neutral-600">up to {DRAFT_REMINDER_DAILY_LIMIT}</span>
            </div>
            <div aria-hidden className="h-1.5 overflow-hidden rounded-full bg-neutral-100">
              <div className="h-full w-2/3 animate-pulse rounded-full bg-amber-400" />
            </div>
          </div>
        )}
        {outcome && (
          <div
            className={`mt-4 rounded-md border px-4 py-3 text-sm ${good ? "border-green-300 bg-green-50 text-green-900" : "border-red-300 bg-red-50 text-red-900"}`}
          >
            <p>
              Sent {plural(outcome.sent, "reminder")} today.
              {outcome.pending > 0 &&
                ` ${plural(outcome.pending, "email")} queued for the next ${remainingReminderDays(outcome.pending)} day${remainingReminderDays(outcome.pending) === 1 ? "" : "s"}.`}
              {outcome.skipped > 0 && ` Skipped ${outcome.skipped}.`}
              {outcome.failed.length > 0 && ` ${plural(outcome.failed.length, "email")} failed.`}
              {outcome.stopped && ` ${outcome.stopped}`}
            </p>
            {outcome.failed.length > 0 && (
              <details className="mt-2">
                <summary className="cursor-pointer underline underline-offset-2">Show failed emails</summary>
                <ul className="mt-2 list-disc pl-5 [overflow-wrap:anywhere]">
                  {outcome.failed.map((failure) => (
                    <li key={failure.email}>
                      {failure.email}: {failure.error}
                    </li>
                  ))}
                </ul>
              </details>
            )}
          </div>
        )}
      </div>

      {/* Cancel comes first, so it has focus and Enter backs out. */}
      <dialog
        ref={dialog}
        onClick={closeOnBackdrop}
        onClose={() => dialog.current?.returnValue === "confirm" && void send()}
        aria-labelledby="draft-reminder-confirm"
        className="m-auto w-[min(28rem,calc(100vw-2rem))] rounded-xl p-0 shadow-xl backdrop:bg-neutral-950/40"
      >
        <form method="dialog" className="flex flex-col gap-3 p-6">
          <h2 id="draft-reminder-confirm" className="text-lg font-semibold">
            Email all {plural(count, "applicant")} with a draft?
          </h2>
          <p className="text-sm text-neutral-600">
            Up to {todayCap} reminder{todayCap === 1 ? "" : "s"} go out today.{" "}
            {overflow > 0
              ? `The other ${plural(overflow, "email")} stay queued and go out automatically on following days (~${laterDays} more day${laterDays === 1 ? "" : "s"}), sharing the ${DRAFT_REMINDER_DAILY_LIMIT}/day Resend budget with decision emails.`
              : `That covers everyone in today’s batch.`}
          </p>
          <p className="text-sm text-neutral-600">
            Each of them gets an email saying: &ldquo;You started your HackHive 2027 application, and it&apos;s still waiting for you.
            &hellip; Applications close [the deadline].&rdquo; with a link back to their application.
          </p>
          <p className="text-sm text-neutral-600">Emails that already went out can&apos;t be unsent. You can cancel remaining queued ones later.</p>
          <div className="mt-2 flex justify-end gap-2">
            <button value="cancel" className={`${button} border border-neutral-300 hover:bg-neutral-100`}>
              Cancel
            </button>
            <button value="confirm" className={`${button} bg-neutral-900 text-white hover:bg-neutral-700`}>
              Confirm and send
            </button>
          </div>
        </form>
      </dialog>

      <dialog
        ref={cancelDialog}
        onClick={closeOnBackdrop}
        onClose={() => cancelDialog.current?.returnValue === "confirm" && void cancel()}
        aria-labelledby="draft-reminder-cancel"
        className="m-auto w-[min(28rem,calc(100vw-2rem))] rounded-xl p-0 shadow-xl backdrop:bg-neutral-950/40"
      >
        <form method="dialog" className="flex flex-col gap-3 p-6">
          <h2 id="draft-reminder-cancel" className="text-lg font-semibold">
            Cancel the remaining queued reminders?
          </h2>
          <p className="text-sm text-neutral-600">
            {activeQueue
              ? `${plural(activeQueue.pending, "email")} still waiting will not be sent on later days. Reminders already sent stay sent.`
              : "Nothing left to cancel."}
          </p>
          <div className="mt-2 flex justify-end gap-2">
            <button value="cancel" className={`${button} border border-neutral-300 hover:bg-neutral-100`}>
              Keep sending
            </button>
            <button value="confirm" className={`${button} bg-neutral-900 text-white hover:bg-neutral-700`}>
              Cancel queued send
            </button>
          </div>
        </form>
      </dialog>
    </section>
  );
}
