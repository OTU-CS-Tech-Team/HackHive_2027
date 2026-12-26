import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  APPLICANT_FILTERS,
  APPLICANTS_LIST_BATCH,
  APPLICANTS_LIST_COLUMNS,
  applicantTab,
  bySubmittedAt,
  loadAllByKeyset,
  parseApplicantFilter,
  type ApplicantListRow,
} from '../src/lib/admin/applicants';
import type { Application } from '../src/lib/application/schema';

type Row = { id: string; submitted_at: string | null };

describe('parseApplicantFilter', () => {
  it('defaults to applied for missing, empty, or unknown status values', () => {
    expect(parseApplicantFilter(undefined)).toBe('applied');
    expect(parseApplicantFilter(['accepted'])).toBe('applied');
    expect(parseApplicantFilter('')).toBe('applied');
    expect(parseApplicantFilter('nope')).toBe('applied');
  });

  it('accepts each applicants tab key', () => {
    for (const key of Object.keys(APPLICANT_FILTERS) as (keyof typeof APPLICANT_FILTERS)[]) {
      expect(parseApplicantFilter(key)).toBe(key);
    }
  });
});

describe('/admin/applicants server/client boundary', () => {
  const page = readFileSync(new URL('../src/app/admin/applicants/page.tsx', import.meta.url), 'utf8');
  const browser = readFileSync(new URL('../src/app/admin/applicants/ApplicantsBrowser.tsx', import.meta.url), 'utf8');
  const shared = readFileSync(new URL('../src/lib/admin/applicants.ts', import.meta.url), 'utf8');

  it('keeps ApplicantsBrowser as a client module and parseApplicantFilter in shared lib', () => {
    expect(browser.trimStart().startsWith('"use client"') || browser.trimStart().startsWith("'use client'")).toBe(true);
    // Directive must be absent at module top (comments mentioning it are fine).
    expect(shared.trimStart().startsWith('"use client"') || shared.trimStart().startsWith("'use client'")).toBe(false);
    expect(shared).toMatch(/export function parseApplicantFilter/);
    expect(browser).not.toMatch(/export function parseApplicantFilter/);
  });

  it('does not import or call non-component helpers from "use client" modules on the server page', () => {
    // Next throws at request time if a Server Component calls a plain function
    // exported from a "use client" module (typecheck/build can still pass).
    const clientImports = [...page.matchAll(/import\s*\{([^}]+)\}\s*from\s*["'](\.\/[^"']+)["']/g)].map((match) => ({
      names: match[1].split(',').map((part) => part.trim().split(/\s+as\s+/).pop()!.trim()).filter(Boolean),
      from: match[2],
    }));

    const clientModules = new Map(
      ['ApplicantsBrowser', 'DecisionControls', 'DraftReminder', 'ApplicantSearch', 'ExpandableApplication'].map((name) => [
        `./${name}`,
        readFileSync(new URL(`../src/app/admin/applicants/${name}.tsx`, import.meta.url), 'utf8'),
      ]),
    );

    for (const { names, from } of clientImports) {
      const source = clientModules.get(from);
      expect(source, `unexpected relative import ${from}`).toBeTruthy();
      expect(source!.trimStart().startsWith('"use client"') || source!.trimStart().startsWith("'use client'")).toBe(true);

      for (const name of names) {
        // React components are PascalCase; calling lowercase helpers from client modules crashes SSR.
        expect(name[0]).toBe(name[0].toUpperCase());
        expect(name).not.toBe('parseApplicantFilter');
      }
    }

    expect(page).toMatch(/parseApplicantFilter/);
    expect(page).toMatch(/from ["']@\/lib\/admin\/applicants["']/);
    expect(page).not.toMatch(/parseApplicantFilter[^;\n]*from ["']\.\/ApplicantsBrowser["']/);
  });

  it('only selects Application columns that exist on the schema type', () => {
    const columns = APPLICANTS_LIST_COLUMNS.split(',').map((part) => part.trim());
    // ApplicantListRow fields are a Pick of Application — every select column must exist there.
    type ListKey = keyof ApplicantListRow;
    type AppKey = keyof Application;
    type Missing = Exclude<ListKey, AppKey>;
    const missingCheck: Missing extends never ? true : never = true;
    expect(missingCheck).toBe(true);

    const listKeys = [
      'id',
      'email',
      'first_name',
      'last_name',
      'university',
      'program',
      'age',
      'status',
      'decision',
      'submitted_at',
      'resume_path',
      'indemnification_path',
    ] as const satisfies readonly ListKey[];
    expect(columns.sort()).toEqual([...listKeys].sort());
  });
});

describe('applicantTab', () => {
  const draft = { status: 'draft' as const, decision: null };
  const pending = { status: 'submitted' as const, decision: null };
  const accepted = { status: 'submitted' as const, decision: 'accepted' as const };
  const waitlisted = { status: 'submitted' as const, decision: 'waitlisted' as const };

  it('puts drafts on the Drafts tab even if something is staged', () => {
    expect(applicantTab(draft, 'accepted')).toBe('draft');
  });

  it('keeps undecided submitted applicants on Pending until something is staged', () => {
    expect(applicantTab(pending, null)).toBe('applied');
  });

  it('moves Accept / Waitlist / Reject into that tab as soon as they are staged', () => {
    expect(applicantTab(pending, 'accepted')).toBe('accepted');
    expect(applicantTab(pending, 'waitlisted')).toBe('waitlisted');
    expect(applicantTab(pending, 'rejected')).toBe('rejected');
  });

  it('lets a staged decision override a released one (and Undo falls back to released)', () => {
    expect(applicantTab(waitlisted, 'accepted')).toBe('accepted');
    expect(applicantTab(accepted, null)).toBe('accepted');
    expect(applicantTab(waitlisted, null)).toBe('waitlisted');
  });
});

const row = (id: string, submitted_at: string | null = null): Row => ({ id, submitted_at });

// Serves rows after a given id, in id order, like .order("id").gt("id", afterId).limit(size).
function pager(rows: Row[], size: number, onPage?: (afterId: string | null) => void) {
  return async (afterId: string | null) => {
    onPage?.(afterId);
    const sorted = [...rows].sort((a, b) => (a.id < b.id ? -1 : 1));
    return { data: sorted.filter((r) => afterId === null || r.id > afterId).slice(0, size), error: null };
  };
}

describe('loadAllByKeyset', () => {
  it('pages on the last id seen and stops on an empty page', async () => {
    const seen: (string | null)[] = [];
    const rows = ['a', 'b', 'c', 'd', 'e'].map((id) => row(id));

    const { data } = await loadAllByKeyset(pager(rows, 2, (afterId) => seen.push(afterId)));

    expect(seen).toEqual([null, 'b', 'd', 'e']);
    expect(data?.map((r) => r.id)).toEqual(['a', 'b', 'c', 'd', 'e']);
  });

  it("doesn't duplicate or skip anyone when someone submits mid-load", async () => {
    const rows = [row('b', '2026-11-01T00:00:00Z'), row('d'), row('f')];
    const page = pager(rows, 1);
    let calls = 0;

    const { data } = await loadAllByKeyset(async (afterId) => {
      // A new applicant lands before the cursor after the first page.
      if (++calls === 2) rows.push(row('a', '2026-11-02T00:00:00Z'));
      return page(afterId);
    });

    expect(data?.map((r) => r.id)).toEqual(['b', 'd', 'f']);
  });

  it('returns the error when a page fails', async () => {
    const error = new Error('boom');
    let calls = 0;

    const result = await loadAllByKeyset(async () => (++calls === 1 ? { data: [row('a')], error: null } : { data: null, error }));

    expect(result).toEqual({ data: null, error });
  });
});

describe('bySubmittedAt', () => {
  it('puts the oldest submission first, drafts last, and breaks ties by id', () => {
    const rows = [
      row('e'),
      row('d', '2026-11-03T00:00:00Z'),
      row('c', '2026-11-01T00:00:00Z'),
      row('a'),
      row('b', '2026-11-01T00:00:00Z'),
    ];

    expect(rows.sort(bySubmittedAt).map((r) => r.id)).toEqual(['b', 'c', 'd', 'a', 'e']);
  });
});

describe('APPLICANTS_LIST_BATCH', () => {
  it('keeps each painted batch in the 25–50 range', () => {
    expect(APPLICANTS_LIST_BATCH).toBeGreaterThanOrEqual(25);
    expect(APPLICANTS_LIST_BATCH).toBeLessThanOrEqual(50);
  });
});
