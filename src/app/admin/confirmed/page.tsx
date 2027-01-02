import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Download, Search } from "lucide-react";
import { Suspense } from "react";
import {
  RSVP_LABELS,
  RSVP_STATES,
  applicantSearchHref,
  countStates,
  hackerName,
  isRsvpState,
  loadAcceptedHackers,
  matchesSearch,
  rsvpState,
  sortHackers,
  type RsvpState,
} from "@/lib/admin/confirmed";
import { requireAdmin } from "@/lib/admin/require-admin";
import { formatDateTime } from "@/lib/time";

export const metadata: Metadata = { title: "Confirmed Hackers | HackHive 2027" };

type SearchParams = Promise<{ rsvp?: string | string[]; q?: string | string[] }>;

export default function ConfirmedHackersPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <main className="mx-auto max-w-5xl mt-6">
      <header className="mb-6">
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Confirmed Hackers</h1>
        <p className="mt-1 text-sm text-neutral-600">
          Accepted hackers RSVP on their dashboard within 7 days. Only confirmed hackers get the hacker dashboard. Declined seats go back to the pools on{" "}
          <Link href="/admin/decisions" className={link}>
            Decisions
          </Link>
          , ready to fill from the waitlist.
        </p>
      </header>
      <Suspense fallback={<p role="status" className="rounded-lg border border-neutral-200 p-5">Loading RSVPs…</p>}>
        <ConfirmedHackers searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

const link = "underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-600";

const PILLS: Record<RsvpState, string> = {
  confirmed: "bg-green-100 text-green-800",
  pending: "bg-blue-100 text-blue-800",
  overdue: "bg-amber-100 text-amber-900",
  declined: "bg-neutral-200 text-neutral-800",
};

const NOTES: Record<RsvpState, string> = {
  confirmed: "Coming, with the full dashboard",
  pending: "Still inside their 7 days",
  overdue: "Past their deadline, no answer",
  declined: "Seat freed",
};

type Filter = RsvpState | "all";

// Overdue depends on the time, so it's worked out per request.
async function requestTime() {
  await connection();
  return Date.now();
}

function hrefFor(filter: Filter, q: string) {
  const params = new URLSearchParams();
  if (filter !== "all") params.set("rsvp", filter);
  if (q) params.set("q", q);
  const query = params.toString();
  return `/admin/confirmed${query ? `?${query}` : ""}`;
}

async function ConfirmedHackers({ searchParams }: { searchParams: SearchParams }) {
  const session = await requireAdmin("/admin/confirmed");
  const { rsvp, q } = await searchParams;
  const filter: Filter = isRsvpState(rsvp) ? rsvp : "all";
  const search = typeof q === "string" ? q.trim() : "";
  const [{ data }, now] = await Promise.all([loadAcceptedHackers(session), requestTime()]);
  if (!data) {
    return (
      <div role="alert" className="rounded-lg border border-amber-300 bg-amber-50 p-5">
        <h2 className="font-semibold">RSVPs couldn&apos;t be loaded</h2>
        <p className="mt-1 text-sm">Refresh to try again. If it keeps failing, check the rsvp migration has been applied.</p>
      </div>
    );
  }

  const counts = countStates(data, now);
  const shown = sortHackers(
    data.filter((hacker) => (filter === "all" || rsvpState(hacker, now) === filter) && matchesSearch(hacker, search)),
    now,
  );
  const exportHref = `/admin/confirmed/export${filter === "all" ? "" : `?rsvp=${filter}`}`;

  return (
    <div className="space-y-6">
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {RSVP_STATES.map((state) => (
          <li key={state}>
            <Link
              href={hrefFor(filter === state ? "all" : state, search)}
              aria-current={filter === state ? "true" : undefined}
              className={`block rounded-lg border p-4 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-600 ${
                filter === state ? "border-neutral-900 bg-neutral-50" : "border-neutral-200 hover:border-neutral-400"
              }`}
            >
              <p className="text-sm text-neutral-600">{RSVP_LABELS[state]}</p>
              <p className="mt-1 text-2xl font-bold tabular-nums">{counts[state]}</p>
              <p className="mt-1 text-xs text-neutral-500">{NOTES[state]}</p>
            </Link>
          </li>
        ))}
      </ul>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <form action="/admin/confirmed" className="flex w-full max-w-md gap-2" role="search">
          {filter !== "all" && <input type="hidden" name="rsvp" value={filter} />}
          <label htmlFor="confirmed-search" className="sr-only">
            Search by name, email or school
          </label>
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-neutral-400" aria-hidden />
            <input
              id="confirmed-search"
              name="q"
              type="search"
              defaultValue={search}
              placeholder="Name, email or school"
              className="min-h-10 w-full rounded-lg border border-neutral-300 py-2 pr-3 pl-9 text-sm"
            />
          </div>
          <button type="submit" className="min-h-10 rounded-lg bg-neutral-900 px-4 text-sm font-medium text-white hover:bg-neutral-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-600">
            Search
          </button>
        </form>
        <a
          href={exportHref}
          className="inline-flex min-h-10 items-center gap-2 self-start rounded-lg border border-neutral-300 px-4 text-sm font-medium hover:border-neutral-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-600 sm:self-auto"
        >
          <Download className="size-4" aria-hidden />
          Export CSV{filter !== "all" && ` (${RSVP_LABELS[filter].toLowerCase()})`}
        </a>
      </div>

      <p className="text-sm text-neutral-600 tabular-nums" role="status">
        {shown.length === data.length ? `${data.length} accepted` : `${shown.length} of ${data.length} accepted`}
        {(filter !== "all" || search) && (
          <>
            {" · "}
            <Link href="/admin/confirmed" className={link}>
              Clear
            </Link>
          </>
        )}
      </p>

      {shown.length === 0 ? (
        <p className="rounded-lg border border-neutral-200 p-5 text-sm text-neutral-600">
          {data.length === 0 ? "Nobody's been accepted yet. Accepts show up here once a wave is released." : "Nobody matches."}
        </p>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-neutral-200">
          <table className="w-full min-w-[44rem] text-left text-sm">
            <thead className="bg-neutral-50 text-neutral-600">
              <tr>
                <th scope="col" className="px-4 py-2 font-medium">Name</th>
                <th scope="col" className="px-4 py-2 font-medium">Email</th>
                <th scope="col" className="px-4 py-2 font-medium">School</th>
                <th scope="col" className="px-4 py-2 font-medium">RSVP</th>
                <th scope="col" className="px-4 py-2 font-medium">Answered</th>
                <th scope="col" className="px-4 py-2 font-medium">Deadline</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100">
              {shown.map((hacker) => {
                const state = rsvpState(hacker, now);
                const name = hackerName(hacker) || "—";
                const applicantsHref = applicantSearchHref(hacker);
                return (
                  <tr key={hacker.id}>
                    <td className="px-4 py-2 font-medium">
                      {applicantsHref ? (
                        <Link href={applicantsHref} className="hover:underline">
                          {name}
                        </Link>
                      ) : (
                        name
                      )}
                    </td>
                    <td className="px-4 py-2 [overflow-wrap:anywhere]">{hacker.email}</td>
                    <td className="px-4 py-2">{hacker.university ?? "—"}</td>
                    <td className="px-4 py-2">
                      <span className={`inline-flex whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium ${PILLS[state]}`}>{RSVP_LABELS[state]}</span>
                    </td>
                    <td className="px-4 py-2 text-neutral-600">{hacker.rsvp_at ? formatDateTime(hacker.rsvp_at) : "—"}</td>
                    <td className={`px-4 py-2 ${state === "overdue" ? "font-medium text-amber-900" : "text-neutral-600"}`}>
                      {hacker.rsvp && hacker.rsvp_deadline ? <span className="text-neutral-400">{formatDateTime(hacker.rsvp_deadline)}</span> : hacker.rsvp_deadline ? formatDateTime(hacker.rsvp_deadline) : "—"}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
