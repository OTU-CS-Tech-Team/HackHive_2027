import Link from "next/link";
import { Suspense } from "react";
import { RoleApplicationView, roleAffiliation } from "@/components/RoleApplicationView";
import { loadAllByKeyset } from "@/lib/admin/applicants";
import { requireAdmin } from "@/lib/admin/require-admin";
import { ROLE_ADMIN_PATHS, type ApplicationRole, type RoleApplicationRow } from "@/lib/application/role-schema";
import { formatDateTime } from "@/lib/time";
import { ReviewNotice } from "../applicants/DecisionControls";
import { DeleteButton, SelectBox, Selection } from "../Selection";
import { deleteRoleApplications } from "./actions";
import { RoleDecisionControls } from "./RoleDecisionControls";

// /admin/judges, /admin/mentors and /admin/volunteers: every submitted application for one
// role, oldest first, searchable, each one expandable like the hacker list.

const PAGE_SIZE = 1000;

const HEADINGS: Record<ApplicationRole, string> = { judge: "Judges", mentor: "Mentors", volunteer: "Volunteers" };

type SearchParams = Promise<{ q?: string | string[]; status?: string | string[] }>;

const FILTERS = { applied: "Pending", accepted: "Accepted", waitlisted: "Waitlisted", rejected: "Rejected" } as const;
type Filter = keyof typeof FILTERS;

const statusOf = (app: RoleApplicationRow): Filter => app.decision ?? "applied";

const EMPTY: Record<Filter, string> = {
  applied: "Nobody is waiting for a decision.",
  accepted: "Nobody has been accepted yet.",
  waitlisted: "Nobody is on the waitlist.",
  rejected: "Nobody has been rejected.",
};

const focusRing = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-600";

export function RoleApplicantsPage({ role, searchParams }: { role: ApplicationRole; searchParams: SearchParams }) {
  return (
    <main className="mx-auto max-w-5xl mt-6">
      <header className="mb-4">
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{HEADINGS[role]}</h1>
      </header>
      <Suspense fallback={<p role="status" className="rounded-lg border border-neutral-200 p-5">Loading applications…</p>}>
        <RoleApplicants role={role} searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

const fullName = (app: RoleApplicationRow) => [app.first_name, app.last_name].filter(Boolean).join(" ");

function matches(app: RoleApplicationRow, query: string) {
  return [fullName(app), app.preferred_name, app.email, app.organization, app.program, app.job_title].some((value) =>
    value?.toLowerCase().includes(query),
  );
}

// Oldest submission first; id breaks ties.
const bySubmitted = (a: RoleApplicationRow, b: RoleApplicationRow) =>
  Date.parse(a.submitted_at) - Date.parse(b.submitted_at) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

async function RoleApplicants({ role, searchParams }: { role: ApplicationRole; searchParams: SearchParams }) {
  const path = ROLE_ADMIN_PATHS[role];
  const session = await requireAdmin(path);
  const { q, status } = await searchParams;
  const search = typeof q === "string" ? q.trim() : "";
  const filter: Filter = typeof status === "string" && Object.hasOwn(FILTERS, status) ? (status as Filter) : "applied";

  const { data, error } = await loadAllByKeyset<RoleApplicationRow>(
    (afterId) => {
      const query = session.from("role_applications").select("*").eq("role", role).order("id").limit(PAGE_SIZE);
      return afterId ? query.gt("id", afterId) : query;
    },
    { sort: bySubmitted },
  );
  if (error || !data) {
    return (
      <div role="alert" className="rounded-lg border border-amber-300 bg-amber-50 p-5">
        <h2 className="font-semibold">Applications couldn&apos;t be loaded</h2>
        <p className="mt-1 text-sm">Refresh to try again. If it keeps failing, check the role_applications migration has been applied.</p>
      </div>
    );
  }

  // Counts follow the search, so the tabs show where a match landed.
  const found = data.filter((app) => !search || matches(app, search.toLowerCase()));
  const count = (key: Filter) => found.filter((app) => statusOf(app) === key).length;
  const shown = found.filter((app) => statusOf(app) === filter);
  const href = (key: Filter) => `${path}?${new URLSearchParams({ status: key, ...(search && { q: search }) })}`;

  return (
    <ReviewNotice>
      <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <nav aria-label={`Filter ${HEADINGS[role].toLowerCase()}`} className="flex gap-1 overflow-x-auto">
          {(Object.keys(FILTERS) as Filter[]).map((key) => (
            <Link
              key={key}
              href={href(key)}
              aria-current={key === filter ? "page" : undefined}
              className={`inline-flex min-h-11 items-center gap-2 rounded-md px-3 py-2 text-sm font-medium whitespace-nowrap ${focusRing} ${key === filter ? "bg-neutral-900 text-white" : "hover:bg-neutral-100"}`}
            >
              {FILTERS[key]}
              <span className="tabular-nums opacity-70">{count(key)}</span>
            </Link>
          ))}
        </nav>
        <form action={path} className="flex gap-2">
          <input type="hidden" name="status" value={filter} />
          <label className="sr-only" htmlFor="role-search">Search by name, email, school or organization</label>
          <input
            id="role-search"
            type="search"
            name="q"
            defaultValue={search}
            placeholder="Name, email or organization"
            className={`min-h-11 w-full min-w-0 rounded-md border border-neutral-300 px-3 py-2 text-base lg:w-64 lg:text-sm ${focusRing}`}
          />
          <button type="submit" className={`inline-flex min-h-11 items-center rounded-md border border-neutral-300 px-4 py-2 text-sm font-medium hover:bg-neutral-100 ${focusRing}`}>
            Search
          </button>
        </form>
      </div>

      {shown.length ? (
        <Selection
          items={shown.map((app) => ({ id: app.id, label: fullName(app) || app.email }))}
          onDelete={deleteRoleApplications}
          warning="This removes the application, its signed indemnification form and resume for good. Their account and any other applications stay. It can't be undone."
        >
          <ul className="divide-y divide-neutral-200 border-y border-neutral-200">
            {shown.map((app) => (
              <RoleApplicantRow key={app.id} app={app} />
            ))}
          </ul>
        </Selection>
      ) : (
        <p className="rounded-lg border border-neutral-200 p-5 text-neutral-600">
          {search ? `Nobody in ${FILTERS[filter]} matches “${search}”.` : EMPTY[filter]}
        </p>
      )}
    </ReviewNotice>
  );
}

const fileButton = `inline-flex min-h-11 items-center rounded-md border border-neutral-300 px-4 py-2 text-sm font-medium hover:bg-neutral-100 ${focusRing}`;

const pill = "inline-flex shrink-0 items-center rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset";

function RoleApplicantRow({ app }: { app: RoleApplicationRow }) {
  const name = fullName(app) || app.email;
  const affiliation = roleAffiliation(app);

  return (
    <li className="flex gap-3 py-4 has-[[data-select]:checked]:bg-amber-50/60">
      <SelectBox id={app.id} label={name} />
      <div className="min-w-0 flex-1">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-semibold break-words">{name}</h2>
              <span className={`${pill} ${app.otu_student ? "bg-blue-50 text-blue-800 ring-blue-300" : "bg-neutral-100 text-neutral-700 ring-neutral-300"}`}>
                {app.otu_student ? "Internal" : "External"}
              </span>
              {app.role === "judge" && app.sunday_available === false && (
                <span className={`${pill} bg-red-50 text-red-800 ring-red-300`} title="Answered No to judging in person on Sunday, January 31">
                  ⚠ Can&apos;t come Sunday
                </span>
              )}
            </div>
            <p className="text-sm break-words text-neutral-600">{app.email}</p>
            {affiliation && <p className="text-sm break-words text-neutral-600">{affiliation}</p>}
            <p className="text-sm text-neutral-600">Submitted {formatDateTime(app.submitted_at)}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2 lg:shrink-0">
            <RoleDecisionControls id={app.id} decision={app.decision} />
            <DeleteButton id={app.id} label={name} />
          </div>
        </div>
        <details className="group mt-2">
          <summary className="inline-flex min-h-11 cursor-pointer items-center text-sm font-medium underline underline-offset-2">
            <span className="group-open:hidden">View application</span>
            <span className="hidden group-open:inline">Close application</span>
          </summary>
          <div className="mt-3">
            <div className="mb-4 flex flex-wrap gap-2">
              {app.resume_path && (
                <a href={`/admin/role-applications/${app.id}/resume`} target="_blank" rel="noreferrer" className={fileButton}>
                  Open resume
                </a>
              )}
              <a href={`/admin/role-applications/${app.id}/indemnification`} target="_blank" rel="noreferrer" className={fileButton}>
                View indemnification form
              </a>
            </div>
            <RoleApplicationView application={app} />
          </div>
        </details>
      </div>
    </li>
  );
}
