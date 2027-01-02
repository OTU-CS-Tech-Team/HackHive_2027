import type { Application } from "@/lib/application/schema";

type Row = { id: string; submitted_at: string | null };
type Page<T> = { data: T[] | null; error: unknown };

// How many applicant cards /admin/applicants paints per "Show more" step.
export const APPLICANTS_LIST_BATCH = 25;

// List + tab counts only need these columns. Essay answers load when a row is opened.
export const APPLICANTS_LIST_COLUMNS =
  "id, email, first_name, last_name, university, program, age, status, decision, submitted_at, resume_path, indemnification_path" as const;

export type ApplicantListRow = {
  id: string;
  email: string;
  first_name: string | null;
  last_name: string | null;
  university: string | null;
  program: string | null;
  age: number | null;
  status: "draft" | "submitted";
  decision: "accepted" | "waitlisted" | "rejected" | null;
  submitted_at: string | null;
  resume_path: string | null;
  indemnification_path: string | null;
};

export const APPLICANT_FILTERS = {
  applied: "Pending",
  accepted: "Accepted",
  waitlisted: "Waitlisted",
  rejected: "Rejected",
  draft: "Drafts",
} as const;

export type ApplicantFilter = keyof typeof APPLICANT_FILTERS;

function isApplicantFilter(value: string): value is ApplicantFilter {
  return Object.hasOwn(APPLICANT_FILTERS, value);
}

/** Shared by the server page (SSR) and the client browser — must stay out of "use client" modules. */
export function parseApplicantFilter(status: string | string[] | undefined): ApplicantFilter {
  return typeof status === "string" && isApplicantFilter(status) ? status : "applied";
}

type Decision = NonNullable<Application["decision"]>;

/** Admin Applicants tab: a staged decision wins over the released one. Emails nobody. */
export type ApplicantTab = "draft" | "applied" | Decision;

export function applicantTab(app: Pick<Application, "status" | "decision">, staged: Decision | null): ApplicantTab {
  if (app.status === "draft") return "draft";
  return staged ?? app.decision ?? "applied";
}

// Keyset paging (Supabase returns at most 1000 rows per query): rows inserted
// mid-load can't shift the pages, so nobody is duplicated or skipped. Stops on
// an empty page, so a server cap lower than the page size can't end the loop
// early. Any failed page fails the whole load, never a partial list.
// `key` is the column the pages are ordered by (default id); the cursor is its
// last value as a string. `sort` orders the result, e.g. bySubmittedAt.
export async function loadAllByKeyset<T extends object>(
  fetchPage: (after: string | null) => PromiseLike<Page<T>>,
  { key = "id" as keyof T, sort }: { key?: keyof T; sort?: (a: T, b: T) => number } = {},
): Promise<{ data: T[]; error: null } | { data: null; error: unknown }> {
  const data: T[] = [];
  for (let after: string | null = null; ;) {
    const { data: page, error } = await fetchPage(after);
    if (error || !page) return { data: null, error: error ?? new Error("No data") };
    if (page.length === 0) return { data: sort ? data.sort(sort) : data, error: null };
    data.push(...page);
    after = String(page[page.length - 1][key]);
  }
}

// Oldest submission first, drafts (no submitted_at) last, id breaks ties.
// Matches Postgres: uuids compare as lowercase hex, so plain string order works.
export function bySubmittedAt(a: Row, b: Row) {
  if (a.submitted_at !== b.submitted_at) {
    if (a.submitted_at === null) return 1;
    if (b.submitted_at === null) return -1;
    const diff = Date.parse(a.submitted_at) - Date.parse(b.submitted_at);
    if (diff) return diff;
  }
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}
