"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { applicantStatus } from "@/components/ApplicationView";
import { APPLICANTS_LIST_BATCH, type ApplicantListRow } from "@/lib/admin/applicants";
import type { Decision } from "@/lib/application/decision-email";
import type { Tier } from "@/lib/hive/tier";
import { formatDateTime } from "@/lib/time";
import { deleteApplicants } from "../actions";
import { DeleteButton, SelectBox, Selection } from "../Selection";
import { MinorPill, TierBadge } from "../hive/TierBadge";
import { DecisionControls } from "./DecisionControls";
import { ExpandableApplication } from "./ExpandableApplication";

const FILTERS = {
  applied: "Pending",
  accepted: "Accepted",
  waitlisted: "Waitlisted",
  rejected: "Rejected",
  draft: "Drafts",
} as const;
type Filter = keyof typeof FILTERS;

const EMPTY: Record<Filter, string> = {
  applied: "Nobody is waiting for a decision.",
  accepted: "Nobody has been accepted yet.",
  waitlisted: "Nobody is on the waitlist.",
  rejected: "Nobody has been rejected.",
  draft: "No unfinished drafts.",
};

const focusRing = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-600";

type TierInfo = { tier: Tier | null; overridden: boolean };

function isFilter(value: string): value is Filter {
  return Object.hasOwn(FILTERS, value);
}

function syncUrl(filter: Filter, search: string) {
  const params = new URLSearchParams();
  params.set("status", filter);
  if (search) params.set("q", search);
  const query = params.toString();
  window.history.replaceState(null, "", `/admin/applicants${query ? `?${query}` : ""}`);
}

const fullName = (app: ApplicantListRow) => [app.first_name, app.last_name].filter(Boolean).join(" ");

// Tabs and "Show more" stay in the browser: the server already loaded the slim
// list once, so switching Pending/Accepted/Drafts does not re-fetch or re-paint
// hundreds of cards. Essay answers still load only when a row is opened.
export function ApplicantsBrowser({
  applications,
  tiers,
  staged,
  initialFilter,
  search,
  draftPanel,
}: {
  applications: ApplicantListRow[];
  tiers: Record<string, TierInfo>;
  staged: Record<string, Decision>;
  initialFilter: Filter;
  search: string;
  draftPanel: ReactNode;
}) {
  const [filter, setFilter] = useState<Filter>(initialFilter);
  const [limit, setLimit] = useState(APPLICANTS_LIST_BATCH);

  const counts = (Object.keys(FILTERS) as Filter[]).reduce(
    (acc, key) => {
      acc[key] = applications.filter((app) => applicantStatus(app) === key).length;
      return acc;
    },
    {} as Record<Filter, number>,
  );
  const matched = applications.filter((app) => applicantStatus(app) === filter);
  const visible = matched.slice(0, limit);
  const remaining = matched.length - visible.length;
  const nextBatch = Math.min(APPLICANTS_LIST_BATCH, remaining);

  const choose = (key: Filter) => {
    setFilter(key);
    setLimit(APPLICANTS_LIST_BATCH);
    syncUrl(key, search);
  };

  return (
    <>
      <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <nav aria-label="Filter applicants" className="flex gap-1 overflow-x-auto">
          {(Object.keys(FILTERS) as Filter[]).map((key) => (
            <button
              key={key}
              type="button"
              onClick={() => choose(key)}
              aria-current={key === filter ? "page" : undefined}
              className={`inline-flex min-h-11 items-center gap-2 rounded-md px-3 py-2 text-sm font-medium whitespace-nowrap ${focusRing} ${key === filter ? "bg-neutral-900 text-white" : "hover:bg-neutral-100"}`}
            >
              {FILTERS[key]}
              <span className="tabular-nums opacity-70">{counts[key]}</span>
            </button>
          ))}
        </nav>
        <form action="/admin/applicants" className="flex gap-2">
          <input type="hidden" name="status" value={filter} />
          <label className="sr-only" htmlFor="applicant-search">
            Search by name, email or school
          </label>
          <input
            id="applicant-search"
            type="search"
            name="q"
            defaultValue={search}
            placeholder="Name, email or school"
            className={`min-h-11 w-full min-w-0 rounded-md border border-neutral-300 px-3 py-2 text-base lg:w-64 lg:text-sm ${focusRing}`}
          />
          <button type="submit" className={`inline-flex min-h-11 items-center rounded-md border border-neutral-300 px-4 py-2 text-sm font-medium hover:bg-neutral-100 ${focusRing}`}>
            Search
          </button>
        </form>
      </div>

      {filter === "draft" && draftPanel}

      {matched.length ? (
        <Selection
          items={visible.map((app) => ({ id: app.id, label: fullName(app) || app.email }))}
          onDelete={deleteApplicants}
          warning="This removes their account, application and resume for good (for admins, just the application). It can't be undone."
        >
          <p className="mb-2 text-sm text-neutral-600" role="status" aria-live="polite">
            Showing {visible.length.toLocaleString("en-US")} of {matched.length.toLocaleString("en-US")}
          </p>
          <ul className="divide-y divide-neutral-200 border-y border-neutral-200">
            {visible.map((app) => (
              <ApplicantRow key={app.id} app={app} tier={tiers[app.id]} staged={staged[app.id] ?? null} />
            ))}
          </ul>
          {remaining > 0 && (
            <div className="mt-4 flex flex-col items-start gap-2 sm:flex-row sm:items-center sm:gap-3">
              <button
                type="button"
                onClick={() => setLimit((current) => current + nextBatch)}
                className={`inline-flex min-h-11 items-center rounded-md border border-neutral-300 px-4 py-2 text-sm font-medium hover:bg-neutral-100 ${focusRing}`}
              >
                Show {nextBatch} more {nextBatch === 1 ? "applicant" : "applicants"}
              </button>
              <p className="text-sm text-neutral-600">{remaining.toLocaleString("en-US")} still hidden</p>
            </div>
          )}
        </Selection>
      ) : (
        <p className="rounded-lg border border-neutral-200 p-5 text-neutral-600">
          {search ? `Nobody in ${FILTERS[filter]} matches “${search}”.` : EMPTY[filter]}
        </p>
      )}
    </>
  );
}

export function parseApplicantFilter(status: string | string[] | undefined): Filter {
  return typeof status === "string" && isFilter(status) ? status : "applied";
}

function ApplicantRow({ app, tier, staged }: { app: ApplicantListRow; tier?: TierInfo; staged: Decision | null }) {
  const name = fullName(app) || app.email;
  const school = [app.university, app.program].filter(Boolean).join(" · ");

  return (
    <li className="flex gap-3 py-4 has-[[data-select]:checked]:bg-amber-50/60">
      <SelectBox id={app.id} label={name} />
      <div className="min-w-0 flex-1">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-semibold break-words">{name}</h2>
              {app.status === "submitted" && (
                <Link
                  href={`/admin/hive?${new URLSearchParams({ ...(tier?.tier ? { tier: tier.tier } : { tier: "unscored" }), q: app.email })}`}
                  className="rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-600"
                  title="Open in Hive Mind"
                >
                  <TierBadge tier={tier?.tier ?? null} overridden={tier?.overridden} />
                </Link>
              )}
              {app.age !== null && app.age < 18 && <MinorPill age={app.age} />}
            </div>
            <p className="text-sm break-words text-neutral-600">{app.email}</p>
            {school && <p className="text-sm break-words text-neutral-600">{school}</p>}
            {app.submitted_at && <p className="text-sm text-neutral-600">Submitted {formatDateTime(app.submitted_at)}</p>}
          </div>
          <div className="flex flex-wrap items-center gap-2 lg:shrink-0">
            {app.status === "submitted" && <DecisionControls id={app.id} name={name} decision={app.decision} staged={staged} />}
            <DeleteButton id={app.id} label={name} />
          </div>
        </div>
        <ExpandableApplication id={app.id} resumePath={app.resume_path} indemnificationPath={app.indemnification_path} />
      </div>
    </li>
  );
}
