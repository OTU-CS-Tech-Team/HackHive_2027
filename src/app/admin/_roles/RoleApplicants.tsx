import Link from "next/link";
import { Suspense } from "react";
import { RoleApplicationView, roleAffiliation } from "@/components/RoleApplicationView";
import { loadAllByKeyset } from "@/lib/admin/applicants";
import { requireAdmin } from "@/lib/admin/require-admin";
import type { ApplicationRole, RoleApplicationRow } from "@/lib/application/role-schema";
import { formatDateTime } from "@/lib/time";

// /admin/mentors and /admin/volunteers: every submitted application for one
// role, oldest first, searchable, each one expandable like the hacker list.

const PAGE_SIZE = 1000;

const HEADINGS: Record<ApplicationRole, string> = { mentor: "Mentors", volunteer: "Volunteers" };

type SearchParams = Promise<{ q?: string | string[]; who?: string | string[] }>;

const WHO = { all: "All", internal: "Ontario Tech students", external: "External" } as const;
type Who = keyof typeof WHO;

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
  const path = role === "mentor" ? "/admin/mentors" : "/admin/volunteers";
  const session = await requireAdmin(path);
  const { q, who: whoParam } = await searchParams;
  const search = typeof q === "string" ? q.trim() : "";
  const who: Who = typeof whoParam === "string" && Object.hasOwn(WHO, whoParam) ? (whoParam as Who) : "all";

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
  const inGroup = (key: Who) => (app: RoleApplicationRow) => key === "all" || (key === "internal") === app.otu_student;
  const shown = found.filter(inGroup(who));
  const href = (key: Who) => `${path}?${new URLSearchParams({ ...(key !== "all" && { who: key }), ...(search && { q: search }) })}`;

  return (
    <>
      <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <nav aria-label={`Filter ${HEADINGS[role].toLowerCase()}`} className="flex gap-1 overflow-x-auto">
          {(Object.keys(WHO) as Who[]).map((key) => (
            <Link
              key={key}
              href={href(key)}
              aria-current={key === who ? "page" : undefined}
              className={`inline-flex min-h-11 items-center gap-2 rounded-md px-3 py-2 text-sm font-medium whitespace-nowrap ${focusRing} ${key === who ? "bg-neutral-900 text-white" : "hover:bg-neutral-100"}`}
            >
              {WHO[key]}
              <span className="tabular-nums opacity-70">{found.filter(inGroup(key)).length}</span>
            </Link>
          ))}
        </nav>
        <form action={path} className="flex gap-2">
          {who !== "all" && <input type="hidden" name="who" value={who} />}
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
        <ul className="divide-y divide-neutral-200 border-y border-neutral-200">
          {shown.map((app) => (
            <RoleApplicantRow key={app.id} app={app} />
          ))}
        </ul>
      ) : (
        <p className="rounded-lg border border-neutral-200 p-5 text-neutral-600">
          {search
            ? `Nobody in ${WHO[who]} matches “${search}”.`
            : `No ${HEADINGS[role].toLowerCase()} have applied${who === "all" ? "" : ` in ${WHO[who]}`} yet.`}
        </p>
      )}
    </>
  );
}

const fileButton = `inline-flex min-h-11 items-center rounded-md border border-neutral-300 px-4 py-2 text-sm font-medium hover:bg-neutral-100 ${focusRing}`;

const pill = "inline-flex shrink-0 items-center rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset";

function RoleApplicantRow({ app }: { app: RoleApplicationRow }) {
  const name = fullName(app) || app.email;
  const affiliation = roleAffiliation(app);

  return (
    <li className="py-4">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="font-semibold break-words">{name}</h2>
        <span className={`${pill} ${app.otu_student ? "bg-blue-50 text-blue-800 ring-blue-300" : "bg-neutral-100 text-neutral-700 ring-neutral-300"}`}>
          {app.otu_student ? "Internal" : "External"}
        </span>
      </div>
      <p className="text-sm break-words text-neutral-600">{app.email}</p>
      {affiliation && <p className="text-sm break-words text-neutral-600">{affiliation}</p>}
      <p className="text-sm text-neutral-600">Submitted {formatDateTime(app.submitted_at)}</p>
      <details className="group mt-2">
        <summary className="inline-flex min-h-11 cursor-pointer items-center text-sm font-medium underline underline-offset-2">
          <span className="group-open:hidden">View application</span>
          <span className="hidden group-open:inline">Close application</span>
        </summary>
        <div className="mt-3">
          <div className="mb-4 flex flex-wrap gap-2">
            <a href={`/admin/role-applications/${app.id}/indemnification`} target="_blank" rel="noreferrer" className={fileButton}>
              View indemnification form
            </a>
          </div>
          <RoleApplicationView application={app} />
        </div>
      </details>
    </li>
  );
}
