import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { applicantStatus } from "@/components/ApplicationView";
import {
  APPLICANTS_LIST_COLUMNS,
  bySubmittedAt,
  loadAllByKeyset,
  parseApplicantFilter,
  type ApplicantListRow,
} from "@/lib/admin/applicants";
import { requireAdmin } from "@/lib/admin/require-admin";
import { STAGED_LOAD_FAILED, loadStagedMap } from "@/lib/decisions/staged";
import { displayTier, type HiveScore } from "@/lib/hive/view";
import { formatDateTime } from "@/lib/time";
import { cooldownAnchor, nextReminderAt, type DraftReminderQueueProgress } from "@/lib/admin/draft-reminders";
import { loadLatestReminderSentAt, loadQueueProgress } from "@/lib/admin/draft-reminder-store";
import { ApplicantsBrowser } from "./ApplicantsBrowser";
import { ReviewNotice } from "./DecisionControls";
import { DraftReminder } from "./DraftReminder";

export const metadata: Metadata = { title: "Applicants | HackHive 2027" };
// Queuing + sending today's 75 reminders can take most of a minute.
export const maxDuration = 60;

type SearchParams = Promise<{ status?: string | string[]; q?: string | string[] }>;

export default function ApplicantsPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <main className="mx-auto max-w-5xl mt-6">
      <header className="mb-4">
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Applicants</h1>
      </header>
      <Suspense fallback={<p role="status" className="rounded-lg border border-neutral-200 p-5">Loading applicants…</p>}>
        <Applicants searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

const fullName = (app: ApplicantListRow) => [app.first_name, app.last_name].filter(Boolean).join(" ");

function matches(app: ApplicantListRow, query: string) {
  return [fullName(app), app.email, app.university].some((value) => value?.toLowerCase().includes(query));
}

const PAGE_SIZE = 1000;

function loadAllApplications(session: Awaited<ReturnType<typeof requireAdmin>>) {
  return loadAllByKeyset<ApplicantListRow>(
    (afterId) => {
      const query = session.from("applications").select(APPLICANTS_LIST_COLUMNS).order("id").limit(PAGE_SIZE);
      return afterId ? query.gt("id", afterId) : query;
    },
    { sort: bySubmittedAt },
  );
}

type TierRow = Pick<HiveScore, "application_id" | "status" | "suggested_tier" | "tier_override">;

// Tier badges only; the Hive Mind page has the rest. A failure (e.g. the migration
// isn't applied yet) leaves all the badges off, never just some of them.
async function loadTiers(session: Awaited<ReturnType<typeof requireAdmin>>) {
  const { data } = await loadAllByKeyset<TierRow>(
    (after) => {
      const query = session.from("hive_scores").select("application_id, status, suggested_tier, tier_override").order("application_id").limit(PAGE_SIZE);
      return after ? query.gt("application_id", after) : query;
    },
    { key: "application_id" },
  );
  return Object.fromEntries(
    (data ?? []).map((row) => [row.application_id, { tier: displayTier(row as HiveScore), overridden: !!row.tier_override }]),
  );
}

async function Applicants({ searchParams }: { searchParams: SearchParams }) {
  const session = await requireAdmin("/admin/applicants");
  const { status, q } = await searchParams;
  const filter = parseApplicantFilter(status);
  const search = typeof q === "string" ? q.trim() : "";

  // Slim columns only (no essay answers). Tab counts and search need everyone;
  // ApplicantsBrowser paints one batch at a time and filters tabs in the browser.
  const [{ data, error }, tiers, staged] = await Promise.all([loadAllApplications(session), loadTiers(session), loadStagedMap(session)]);
  if (error) {
    return (
      <div role="alert" className="rounded-lg border border-amber-300 bg-amber-50 p-5">
        <h2 className="font-semibold">Applicants couldn&apos;t be loaded</h2>
        <p className="mt-1 text-sm">Refresh to try again.</p>
      </div>
    );
  }

  const found = (data ?? []).filter((app) => !search || matches(app, search.toLowerCase()));
  const stagedRecord = Object.fromEntries(staged.map);

  return (
    <ReviewNotice>
      {staged.failed && (
        <p role="alert" className="mb-4 rounded-md border border-amber-300 bg-amber-50 px-4 py-2 text-sm text-amber-950">
          {STAGED_LOAD_FAILED}
        </p>
      )}
      <ApplicantsBrowser
        key={`${filter}:${search}`}
        applications={found}
        tiers={tiers}
        staged={stagedRecord}
        initialFilter={filter}
        search={search}
        draftPanel={
          <Reminders
            session={session}
            ids={(data ?? []).filter((app) => applicantStatus(app) === "draft").map((app) => app.id)}
          />
        }
      />
    </ReviewNotice>
  );
}

// "Days ago" depends on the time, so it's worked out per request.
async function requestTime() {
  await connection();
  return Date.now();
}

// "today", "yesterday", "3 days ago", next to the reminder's date.
function daysAgo(iso: string, now: number) {
  const day = (time: number) => new Date(time).toLocaleDateString("en-CA", { timeZone: "America/Toronto" });
  const days = Math.round((Date.parse(day(now)) - Date.parse(day(Date.parse(iso)))) / 86_400_000);
  return days <= 0 ? "today" : days === 1 ? "yesterday" : `${days} days ago`;
}

// The "remind every draft" box, then when the last reminder went out, who sent it, and
// how it went. The last run also sets the cooldown before the next one can go out.
async function Reminders({ session, ids }: { session: Awaited<ReturnType<typeof requireAdmin>>; ids: string[] }) {
  const { data: run, error } = await session
    .from("draft_reminder_runs")
    .select("id, started_at, recipients, sent, failed, skipped, sender:profiles!sent_by(full_name, email)")
    .order("started_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  const now = await requestTime();

  type Sender = { full_name: string | null; email: string | null };
  const joined = run?.sender as Sender | Sender[] | null | undefined;
  const sender = Array.isArray(joined) ? joined[0] : joined;

  let queue: DraftReminderQueueProgress | null = null;
  let queueError: string | null = null;
  let lastSentAt: string | null = null;
  if (run) {
    try {
      queue = await loadQueueProgress(session, run.id, run.recipients);
    } catch (loadError) {
      queueError = loadError instanceof Error ? loadError.message : "Couldn't load the reminder queue.";
    }
  }
  try {
    lastSentAt = await loadLatestReminderSentAt(session);
  } catch {
    // Cooldown falls back to started_at alone.
  }
  const anchor = cooldownAnchor(run?.started_at, lastSentAt);
  const next = nextReminderAt(anchor);
  const cooldown = next && next > now ? { until: next, label: formatDateTime(new Date(next).toISOString()) } : null;
  const pending = queue?.pending ?? 0;
  const handled = run ? run.sent + run.failed + run.skipped : 0;

  return (
    <>
      <DraftReminder ids={ids} now={now} cooldown={cooldown} queue={queue} />
      <section aria-labelledby="last-reminder-heading" className="mb-4 rounded-lg border border-neutral-200 p-5">
        <h2 id="last-reminder-heading" className="text-sm font-medium text-neutral-600">
          Last reminder
        </h2>
        {error ? (
          <p className="mt-1 text-sm text-red-700">Couldn&apos;t load it. Check the draft_reminder_runs migration has been applied.</p>
        ) : !run ? (
          <p className="mt-1 font-semibold">No reminders sent yet.</p>
        ) : (
          <>
            <p className="mt-1 font-semibold">
              {formatDateTime(run.started_at)} <span className="font-normal text-neutral-600">({daysAgo(run.started_at, now)})</span>
            </p>
            <p className="mt-1 text-sm text-neutral-600">
              {sender && <>By {sender.full_name || sender.email} · </>}
              {run.sent} of {run.recipients} sent
              {run.failed > 0 && ` · ${run.failed} failed`}
              {run.skipped > 0 && ` · ${run.skipped} skipped`}
              {pending > 0
                ? ` · ${pending} queued for later days`
                : handled < run.recipients
                  ? ` · finished early (${run.recipients - handled} not sent)`
                  : null}
            </p>
            {queueError && <p className="mt-1 text-sm text-red-700">{queueError}</p>}
          </>
        )}
      </section>
    </>
  );
}
