import type { Metadata } from "next";
import Link from "next/link";
import { ChevronDown } from "lucide-react";
import { Suspense, type ReactNode } from "react";
import { loadAllByKeyset } from "@/lib/admin/applicants";
import { utcDayStartIso } from "@/lib/admin/draft-reminders";
import { nextWaveEmailCronIso, WAVE_EMAIL_DAILY_LIMIT } from "@/lib/admin/wave-emails";
import { requireAdmin } from "@/lib/admin/require-admin";
import type { Decision } from "@/lib/application/decision-email";
import type { Application } from "@/lib/application/schema";
import { holdsSeat, tallyPools, targetsFrom, totalSeats, type Accept, type PoolTally } from "@/lib/decisions/pools";
import { loadStagedDecisions } from "@/lib/decisions/staged";
import { POOLS, POOL_LABELS } from "@/lib/review/pools";
import { loadOutcomes } from "@/lib/review/summary";
import { formatDateTime } from "@/lib/time";
import { ReviewNotice } from "../applicants/DecisionControls";
import { PromoteWaitlist, QueueStatus, ReleasePanel, RetryUnsent, StageReviewOutcomes, UndoStaged } from "./DecisionsClient";

export const metadata: Metadata = { title: "Decisions | HackHive 2027" };

// Sending a wave's emails is batched to fit well inside this.
export const maxDuration = 60;

export default function DecisionsPage() {
  return (
    <main className="mx-auto max-w-3xl mt-6">
      <header className="mb-6">
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Decisions</h1>
        <p className="mt-1 text-sm text-neutral-600">Nobody hears anything until you release a wave.</p>
      </header>
      <Suspense fallback={<p role="status" className="rounded-lg border border-neutral-200 p-5">Loading decisions…</p>}>
        <Decisions />
      </Suspense>
    </main>
  );
}

type Session = Awaited<ReturnType<typeof requireAdmin>>;
type App = Pick<Application, "id" | "email" | "first_name" | "last_name" | "preferred_name" | "university" | "year_of_study" | "decision" | "rsvp" | "submitted_at">;
type Wave = { id: number; includes_rejections: boolean; released_by: string | null; released_at: string };
type WaveEmail = {
  wave_id: number;
  application_id: string;
  decision: Decision;
  sent_at: string | null;
  error: string | null;
  attempts: number;
};
type WaveEmailDispatch = {
  wave_id: number;
  application_id: string;
  ambiguous_at: string | null;
};

const PAGE_SIZE = 1000;
const APP_COLUMNS = "id, email, first_name, last_name, preferred_name, university, year_of_study, decision, rsvp, submitted_at";

async function loadDecisions(session: Session) {
  const dayStart = utcDayStartIso();
  const [apps, staged, waves, outcomes, settings, draftSentToday, dispatch] = await Promise.all([
    loadAllByKeyset<App>((after) => {
      const query = session.from("applications").select(APP_COLUMNS).eq("status", "submitted").order("id").limit(PAGE_SIZE);
      return after ? query.gt("id", after) : query;
    }),
    loadStagedDecisions(session),
    session.from("release_waves").select("id, includes_rejections, released_by, released_at").order("released_at").order("id"),
    loadOutcomes(session),
    session.from("review_settings").select("otu_seats, lower_years_seats, general_seats").eq("id", 1).maybeSingle(),
    session
      .from("draft_reminder_queue")
      .select("id", { count: "exact", head: true })
      .eq("status", "sent")
      .gte("sent_at", dayStart),
    // Ambiguous sends need admin action — load every dispatch row with ambiguous_at set.
    loadAllByKeyset<WaveEmailDispatch>(
      (after) => {
        const query = session
          .from("wave_email_dispatch")
          .select("wave_id, application_id, ambiguous_at")
          .not("ambiguous_at", "is", null)
          .order("application_id")
          .limit(PAGE_SIZE);
        return after ? query.gt("application_id", after) : query;
      },
      { key: "application_id" },
    ),
  ]);
  if (!apps.data || !staged.data || waves.error || !waves.data || !outcomes.data || !settings.data || !dispatch.data) {
    return null;
  }

  // One wave at a time: wave_emails' key is (wave, applicant), and keyset paging needs a single column.
  const emails = await Promise.all(
    (waves.data as Wave[]).map((wave) =>
      loadAllByKeyset<WaveEmail>(
        (after) => {
          const query = session
            .from("wave_emails")
            .select("wave_id, application_id, decision, sent_at, error, attempts")
            .eq("wave_id", wave.id)
            .order("application_id")
            .limit(PAGE_SIZE);
          return after ? query.gt("application_id", after) : query;
        },
        { key: "application_id" },
      ),
    ),
  );
  if (emails.some((result) => !result.data)) return null;

  const adminIds = [...new Set((waves.data as Wave[]).map((wave) => wave.released_by).filter((id): id is string => !!id))];
  const { data: admins } = adminIds.length
    ? await session.from("profiles").select("id, full_name, email").in("id", adminIds)
    : { data: [] as { id: string; full_name: string | null; email: string | null }[] };

  return {
    apps: apps.data,
    staged: staged.data,
    outcomes: outcomes.data,
    targets: targetsFrom(settings.data),
    waves: waves.data as Wave[],
    emails: emails.flatMap((result) => result.data ?? []),
    ambiguous: dispatch.data,
    admins: admins ?? [],
    draftSentToday: draftSentToday.count ?? 0,
  };
}

const fullName = (app: App) => [app.preferred_name || app.first_name, app.last_name].filter(Boolean).join(" ") || app.email;
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
const DECISIONS: Decision[] = ["accepted", "waitlisted", "rejected"];

async function Decisions() {
  const session = await requireAdmin("/admin/decisions");
  const loaded = await loadDecisions(session);
  if (!loaded) {
    return (
      <div role="alert" className="rounded-lg border border-amber-300 bg-amber-50 p-5">
        <h2 className="font-semibold">Decisions couldn&apos;t be loaded</h2>
        <p className="mt-1 text-sm">Refresh to try again. If it keeps failing, check the blind_review, release_waves and review_decisions migrations have been applied.</p>
      </div>
    );
  }

  const appById = new Map(loaded.apps.map((app) => [app.id, app]));
  // Only staged rows that would change something: release drops the rest.
  const staged = loaded.staged.filter((row) => {
    const app = appById.get(row.application_id);
    return app && app.decision !== row.decision;
  });
  const stagedById = new Map(staged.map((row) => [row.application_id, row]));
  const stagedCount = (decision: Decision) => staged.filter((row) => row.decision === decision).length;
  const pendingReview = loaded.apps.filter((app) => !app.decision && !stagedById.has(app.id)).length;
  const waitlisted = loaded.apps.filter((app) => app.decision === "waitlisted" && !stagedById.has(app.id)).length;

  // Seats: released accepts, staged accepts, and blind review accepts with nothing staged yet.
  const reviewPool = new Map(loaded.outcomes.flatMap((row) => (row.outcome === "accepted" && row.pool ? [[row.application_id, row.pool] as const] : [])));
  const accepts: Accept[] = loaded.apps.flatMap((app) => {
    const stagedRow = stagedById.get(app.id);
    const effective = stagedRow?.decision ?? app.decision ?? (reviewPool.has(app.id) ? "accepted" : null);
    if (effective !== "accepted") return [];
    // Declined their spot: the seat is free again.
    if (!stagedRow && app.decision === "accepted" && !holdsSeat(app)) return [];
    const state = stagedRow ? "staged" : app.decision ? "sent" : "review";
    return [{ ...poolFields(app), state, reviewPool: reviewPool.get(app.id) ?? null, stagedAt: stagedRow?.staged_at ?? null }];
  });
  const pools = tallyPools(accepts, loaded.targets);
  const seats = totalSeats(loaded.targets);

  // Blind review outcomes waiting to be staged (no decision, nothing staged).
  const fromReview = loaded.outcomes.filter((row) => {
    const app = appById.get(row.application_id);
    return app && !app.decision && !stagedById.has(app.id);
  });
  const fromReviewCount = (decision: Decision) => fromReview.filter((row) => row.outcome === decision).length;

  const adminName = new Map(loaded.admins.map((admin) => [admin.id, admin.full_name || admin.email || "Admin"]));
  const emailsByWave = new Map<number, WaveEmail[]>();
  for (const email of loaded.emails) emailsByWave.set(email.wave_id, [...(emailsByWave.get(email.wave_id) ?? []), email]);
  const ambiguousKeys = new Set(loaded.ambiguous.map((row) => `${row.wave_id}:${row.application_id}`));
  const dayStart = utcDayStartIso();
  // Shared Resend budget: decision-wave sends + draft reminders since midnight UTC.
  const waveSentToday = loaded.emails.filter((email) => email.sent_at && email.sent_at >= dayStart).length;
  const sentToday = waveSentToday + loaded.draftSentToday;
  const waves = loaded.waves.map((wave, i) => {
    const emails = emailsByWave.get(wave.id) ?? [];
    const waiting = emails.filter((email) => !email.sent_at);
    const ambiguous = waiting.filter((email) => ambiguousKeys.has(`${email.wave_id}:${email.application_id}`));
    const queuedOnly = waiting.filter((email) => !ambiguousKeys.has(`${email.wave_id}:${email.application_id}`));
    return {
      wave,
      number: i + 1,
      emails,
      waiting,
      ambiguous,
      queuedOnly,
      unsent: waiting.length,
      lastError: waiting.find((email) => email.error)?.error ?? null,
    };
  });
  const stuck = waves.filter((wave) => wave.unsent > 0);
  const queued = stuck.reduce((sum, wave) => sum + wave.queuedOnly.length, 0);
  const ambiguousTotal = stuck.reduce((sum, wave) => sum + wave.ambiguous.length, 0);
  const nextBatchLabel = formatDateTime(nextWaveEmailCronIso());
  const acceptedTotal = accepts.length;
  const declined = loaded.apps.filter((app) => app.decision === "accepted" && app.rsvp === "declined" && !stagedById.has(app.id)).length;

  return (
    <ReviewNotice>
      <div className="space-y-8">
        <QueueStatus
          sentToday={sentToday}
          queued={queued}
          ambiguous={ambiguousTotal}
          nextBatchLabel={nextBatchLabel}
        />

        {stuck.map(({ wave, number, unsent, lastError, waiting, ambiguous, queuedOnly }) => (
          <div key={wave.id} role="alert" className="rounded-lg border border-amber-300 bg-amber-50 p-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div className="min-w-0 text-sm">
                <p className="font-semibold">
                  Wave {number}: {plural(unsent, "email")} still waiting
                  {ambiguous.length > 0 ? ` (${ambiguous.length} need confirmation before retry)` : ""}
                </p>
                <p className="text-amber-900">
                  {ambiguous.length > 0
                    ? "Confirm whether these went out in Resend, then press Retry. Automatic cron will not resend them."
                    : sentToday >= WAVE_EMAIL_DAILY_LIMIT
                      ? `Today's ${WAVE_EMAIL_DAILY_LIMIT} budget is used. Automatic send ${nextBatchLabel}.`
                      : `Remaining budget today: ${Math.max(0, WAVE_EMAIL_DAILY_LIMIT - sentToday)}. Or retry below.`}
                </p>
                {lastError && <p className="break-words text-amber-900">Last error: {lastError}</p>}
              </div>
              <RetryUnsent waveId={wave.id} unsent={unsent} />
            </div>
            {ambiguous.length > 0 && (
              <div className="mt-3">
                <h3 className="text-sm font-semibold text-red-800">
                  Needs confirmation <span className="font-normal tabular-nums">({ambiguous.length})</span>
                </h3>
                <WaitingList waiting={ambiguous} appById={appById} ambiguous />
              </div>
            )}
            {queuedOnly.length > 0 && (
              <div className={ambiguous.length > 0 ? "mt-3" : undefined}>
                {ambiguous.length > 0 && (
                  <h3 className="text-sm font-semibold text-amber-900">
                    Queued for automatic send <span className="font-normal tabular-nums">({queuedOnly.length})</span>
                  </h3>
                )}
                <WaitingList waiting={queuedOnly} appById={appById} />
              </div>
            )}
            {ambiguous.length === 0 && queuedOnly.length === 0 && (
              <WaitingList waiting={waiting} appById={appById} />
            )}
          </div>
        ))}

        <section aria-labelledby="review-heading" className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 id="review-heading" className="font-semibold">From blind review</h2>
            <p className="text-sm text-neutral-600 tabular-nums">
              {fromReview.length === 0 ? (
                <>
                  Nothing waiting. Outcomes land here once two{" "}
                  <Link href="/admin/review" className={link}>
                    reviewers
                  </Link>{" "}
                  agree.
                </>
              ) : (
                <>
                  {plural(fromReviewCount("accepted"), "accept")}, {plural(fromReviewCount("waitlisted"), "waitlist")} and{" "}
                  {plural(fromReviewCount("rejected"), "rejection")} ready to stage. Staging emails nobody.
                </>
              )}
            </p>
          </div>
          <StageReviewOutcomes count={fromReview.length} />
        </section>

        <ReleasePanel
          nextWave={loaded.waves.length + 1}
          accepts={stagedCount("accepted")}
          waitlists={stagedCount("waitlisted")}
          rejections={stagedCount("rejected")}
          undecided={pendingReview}
          sentToday={sentToday}
          // Release sends only what was staged up to the newest row shown here.
          stagedBefore={staged.reduce<string | null>((max, row) => (!max || row.staged_at > max ? row.staged_at : max), null)}
        />

        <section aria-labelledby="seats-heading">
          <div className="mb-3 flex items-baseline justify-between gap-2">
            <h2 id="seats-heading" className="font-semibold">Seats</h2>
            <p className="text-sm text-neutral-600 tabular-nums">
              {acceptedTotal} of {seats}
            </p>
          </div>
          <ul className="space-y-3">
            {POOLS.map((pool) => (
              <PoolRow key={pool} label={POOL_LABELS[pool]} tally={pools[pool]} />
            ))}
          </ul>
          <p className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-neutral-600">
            <span className="inline-flex items-center gap-1.5">
              <span aria-hidden className="size-2 rounded-full bg-amber-600" /> Accepted
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span aria-hidden className="size-2 rounded-full bg-amber-400" /> Staged
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span aria-hidden className="size-2 rounded-full bg-amber-200" /> Accepted in review, not staged
            </span>
            <span>Targets are the blind review seats. Accepting by hand uses up seats too.</span>
          </p>
          {declined > 0 && (
            <p className="mt-2 text-sm text-neutral-600">
              <span className="tabular-nums">{declined === 1 ? "1 hacker" : `${declined} hackers`}</span> declined their spot, so{" "}
              {declined === 1 ? "that seat is" : "those seats are"} free again. See{" "}
              <Link href="/admin/confirmed" className={link}>
                Confirmed Hackers
              </Link>
              .
            </p>
          )}
        </section>

        <section aria-labelledby="waitlist-heading" className="flex flex-col gap-3 border-t border-neutral-200 pt-6 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 id="waitlist-heading" className="font-semibold">Waitlist</h2>
            <p className="text-sm text-neutral-600">
              <span className="tabular-nums">{waitlisted === 1 ? "1 person" : `${waitlisted} people`}</span>. Promoting stages accepts in blind review&apos;s waitlist order, then by Hive Mind rank.
            </p>
          </div>
          {/* key: a new waitlist size resets the count, so it never starts above what is left. */}
          <PromoteWaitlist key={waitlisted} waitlisted={waitlisted} />
        </section>

        <div className="divide-y divide-neutral-200 border-y border-neutral-200">
          <Disclosure title="Staged, not sent" count={staged.length}>
            {staged.length === 0 ? (
              <p className="text-sm text-neutral-600">
                Nothing staged. Stage blind review outcomes above, or decide on people from{" "}
                <Link href="/admin/applicants" className={link}>
                  Applicants
                </Link>{" "}
                or{" "}
                <Link href="/admin/hive" className={link}>
                  Hive Mind
                </Link>
                .
              </p>
            ) : (
              <div className="space-y-4">
                {DECISIONS.map((decision) => {
                  const rows = staged.filter((row) => row.decision === decision).toSorted((a, b) => a.staged_at.localeCompare(b.staged_at));
                  return (
                    <NameGroup key={decision} title={GROUP_TITLES[decision]} count={rows.length}>
                      {rows.map((row) => {
                        const app = appById.get(row.application_id)!;
                        return (
                          <NameRow key={row.application_id} app={app} note={app.decision ? `was ${app.decision}` : null}>
                            <UndoStaged id={row.application_id} name={fullName(app)} />
                          </NameRow>
                        );
                      })}
                    </NameGroup>
                  );
                })}
              </div>
            )}
          </Disclosure>
          <Disclosure title="Past waves" count={waves.length}>
            {waves.length === 0 ? (
              <p className="text-sm text-neutral-600">No waves yet.</p>
            ) : (
              <ol className="divide-y divide-neutral-100">
                {waves.toReversed().map(({ wave, number, emails, unsent, waiting, ambiguous, queuedOnly }) => {
                  const delivered = emails.filter((email) => email.sent_at);
                  return (
                    <li key={wave.id}>
                      <details className="group/wave" open={unsent > 0}>
                        <summary className="flex min-h-11 cursor-pointer list-none items-start justify-between gap-3 py-2 text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-600 [&::-webkit-details-marker]:hidden">
                          <span className="min-w-0">
                            <span className="block font-medium">
                              Wave {number}
                              {wave.includes_rejections && <span className="font-normal text-neutral-600"> (final)</span>}
                            </span>
                            <span className="block text-neutral-600">
                              {formatDateTime(wave.released_at)} by {(wave.released_by && adminName.get(wave.released_by)) || "Admin"}.{" "}
                              {DECISIONS.map((decision) => countOf(emails, decision))
                                .filter(Boolean)
                                .join(", ")}
                              .{" "}
                              {unsent
                                ? `${unsent} waiting${ambiguous.length ? ` (${ambiguous.length} need confirmation)` : ""} · ${delivered.length} sent.`
                                : "All sent."}
                            </span>
                          </span>
                          <span className="shrink-0 pt-0.5 text-sm underline underline-offset-2">
                            <span className="group-open/wave:hidden">Show names</span>
                            <span className="hidden group-open/wave:inline">Hide names</span>
                          </span>
                        </summary>
                        <div className="space-y-4 pt-1 pb-3">
                          {ambiguous.length > 0 && (
                            <div>
                              <h3 className="text-sm font-semibold text-red-800">
                                Needs confirmation <span className="font-normal tabular-nums">({ambiguous.length})</span>
                              </h3>
                              <WaitingList waiting={ambiguous} appById={appById} compact ambiguous />
                            </div>
                          )}
                          {queuedOnly.length > 0 && (
                            <div>
                              <h3 className="text-sm font-semibold text-amber-900">
                                Still waiting <span className="font-normal tabular-nums">({queuedOnly.length})</span>
                              </h3>
                              <WaitingList waiting={queuedOnly} appById={appById} compact />
                            </div>
                          )}
                          {unsent > 0 && ambiguous.length === 0 && queuedOnly.length === 0 && (
                            <div>
                              <h3 className="text-sm font-semibold text-amber-900">
                                Still waiting <span className="font-normal tabular-nums">({unsent})</span>
                              </h3>
                              <WaitingList waiting={waiting} appById={appById} compact />
                            </div>
                          )}
                          {DECISIONS.map((decision) => {
                            const rows = delivered
                              .filter((email) => email.decision === decision)
                              .map((email) => ({ email, app: appById.get(email.application_id) }))
                              .filter((row): row is { email: WaveEmail; app: App } => !!row.app)
                              .toSorted((a, b) => fullName(a.app).localeCompare(fullName(b.app)));
                            return (
                              <NameGroup key={decision} title={SENT_TITLES[decision]} count={rows.length}>
                                {rows.map(({ email, app }) => (
                                  <NameRow
                                    key={app.id}
                                    app={app}
                                    note={app.decision !== decision ? `now ${app.decision ?? "pending"}` : null}
                                    detail={email.sent_at ? `sent ${formatDateTime(email.sent_at)}` : null}
                                  />
                                ))}
                              </NameGroup>
                            );
                          })}
                        </div>
                      </details>
                    </li>
                  );
                })}
              </ol>
            )}
          </Disclosure>
        </div>
      </div>
    </ReviewNotice>
  );
}

const link = "underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-600";

const NOUNS: Record<Decision, string> = { accepted: "accept", waitlisted: "waitlist", rejected: "rejection" };
function countOf(emails: WaveEmail[], decision: Decision) {
  const n = emails.filter((email) => email.decision === decision).length;
  return n ? plural(n, NOUNS[decision]) : "";
}

function poolFields(app: App) {
  return { id: app.id, university: app.university, year_of_study: app.year_of_study, submittedAt: app.submitted_at };
}

function PoolRow({ label, tally }: { label: string; tally: PoolTally }) {
  const total = tally.sent + tally.staged + tally.review;
  // A pool over its target fills the bar in proportion.
  const scale = Math.max(tally.target, total, 1);
  const width = (n: number) => `${(n / scale) * 100}%`;
  return (
    <li className="grid grid-cols-[7.5rem_1fr_auto] items-center gap-3 text-sm sm:grid-cols-[9rem_1fr_6rem]">
      <span className="font-medium">{label}</span>
      <div
        role="img"
        aria-label={`${tally.sent} accepted, ${tally.staged} staged and ${tally.review} accepted in review, of ${tally.target}`}
        className="flex h-2.5 overflow-hidden rounded-full bg-neutral-100"
      >
        <div className="h-full bg-amber-600" style={{ width: width(tally.sent) }} />
        <div className="h-full bg-amber-400" style={{ width: width(tally.staged) }} />
        <div className="h-full bg-amber-200" style={{ width: width(tally.review) }} />
      </div>
      <span className={`text-right tabular-nums ${total > tally.target ? "font-semibold text-amber-800" : "text-neutral-700"}`}>
        {total} / {tally.target}
      </span>
    </li>
  );
}

function Disclosure({ title, count, children }: { title: string; count: number; children: ReactNode }) {
  return (
    <details className="group">
      <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-600 [&::-webkit-details-marker]:hidden">
        <h2 className="font-semibold">
          {title} <span className="font-normal text-neutral-600 tabular-nums">({count})</span>
        </h2>
        <ChevronDown aria-hidden className="size-4 text-neutral-500 transition-transform group-open:rotate-180 motion-reduce:transition-none" />
      </summary>
      <div className="pb-4">{children}</div>
    </details>
  );
}

const GROUP_TITLES: Record<Decision, string> = { accepted: "Accepting", waitlisted: "Waitlisting", rejected: "Rejecting (held for the final wave)" };
const SENT_TITLES: Record<Decision, string> = { accepted: "Accepted", waitlisted: "Waitlisted", rejected: "Rejected" };

function NameGroup({ title, count, children }: { title: string; count: number; children: ReactNode }) {
  if (!count) return null;
  return (
    <div>
      <h3 className="text-sm font-semibold">
        {title} <span className="font-normal text-neutral-600 tabular-nums">({count})</span>
      </h3>
      <ul className="mt-1 divide-y divide-neutral-100">{children}</ul>
    </div>
  );
}

function NameRow({
  app,
  note,
  warning,
  detail,
  children,
}: {
  app: App;
  note?: string | null;
  warning?: string | null;
  detail?: string | null;
  children?: ReactNode;
}) {
  return (
    <li className="flex min-h-11 items-center justify-between gap-3 py-1">
      <p className="min-w-0 text-sm break-words">
        <span className="font-medium">{fullName(app)}</span>
        {fullName(app) !== app.email && <span className="text-neutral-600"> {app.email}</span>}
        {note && <span className="text-neutral-600"> ({note})</span>}
        {detail && <span className="text-neutral-600"> · {detail}</span>}
        {warning && <span className="font-medium text-red-700"> {warning}</span>}
      </p>
      {children}
    </li>
  );
}

function WaitingList({
  waiting,
  appById,
  compact = false,
  ambiguous = false,
}: {
  waiting: WaveEmail[];
  appById: Map<string, App>;
  compact?: boolean;
  ambiguous?: boolean;
}) {
  const rows = waiting
    .map((email) => ({ email, app: appById.get(email.application_id) }))
    .filter((row): row is { email: WaveEmail; app: App } => !!row.app)
    .toSorted((a, b) => fullName(a.app).localeCompare(fullName(b.app)));
  if (!rows.length) return null;
  return (
    <ul
      className={`divide-y ${
        ambiguous
          ? compact
            ? "mt-1 divide-red-100/80"
            : "mt-3 divide-red-100/80 rounded-md border border-red-200 bg-white/70"
          : compact
            ? "mt-1 divide-amber-100/80"
            : "mt-3 divide-amber-100/80 rounded-md border border-amber-200 bg-white/70"
      }`}
    >
      {rows.map(({ email, app }) => {
        const parts = [
          NOUNS[email.decision],
          ambiguous ? "confirm in Resend before retry" : null,
          email.attempts > 0 ? `${email.attempts} attempt${email.attempts === 1 ? "" : "s"}` : null,
          email.error ? `last error: ${email.error}` : null,
        ].filter(Boolean);
        return <NameRow key={app.id} app={app} warning={parts.join(" · ")} />;
      })}
    </ul>
  );
}
