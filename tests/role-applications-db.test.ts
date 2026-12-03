import { PGlite } from '@electric-sql/pglite';
import { readFile } from 'node:fs/promises';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

const db = new PGlite();
const migration = (name: string) => readFile(`supabase/migrations/${name}.sql`, 'utf8');
const USER = '11111111-1111-4111-8111-111111111111';
const OTHER = '22222222-2222-4222-8222-222222222222';
const ADMIN = '33333333-3333-4333-8333-333333333333';

let counter = 0;
// Judges answer the Sunday question instead of picking blocks.
const judgeAvailability = { sunday_available: true, availability: null };

async function insert(overrides: Record<string, unknown> = {}) {
  counter += 1;
  const row: Record<string, unknown> = {
    user_id: USER, email: 'ada@example.com', role: 'mentor', submission_id: `sub-${counter}`,
    first_name: 'Ada', last_name: 'Lovelace', phone: '4165550100', otu_student: false,
    availability: ['Saturday morning'], tshirt_size: 'M',
    consent_coc: true, consent_privacy: true, consent_indemnification: true, consent_esignature: true,
    consent_mlh_coc: true, consent_mlh_share: true, indemnification_path: `${USER}/mentor-sub.pdf`,
    resume_path: `${USER}/mentor-resume-1.pdf`,
    ...overrides,
  };
  const names = Object.keys(row);
  await db.query(
    `insert into public.role_applications(${names.join(', ')}) values (${names.map((_, i) => `$${i + 1}`).join(', ')})`,
    names.map((n) => row[n]),
  );
}

async function asUser<T>(uid: string, run: () => Promise<T>): Promise<T> {
  await db.exec(`begin; set local role authenticated; select set_config('test.uid', '${uid}', true);`);
  try {
    return await run();
  } finally {
    await db.exec('rollback;');
  }
}

beforeAll(async () => {
  await db.exec(`
    create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
    create schema auth; create schema storage;
    create table auth.users(id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
    create function auth.jwt() returns jsonb language sql stable as $$ select jsonb_build_object('email', current_setting('test.email', true)) $$;
    create table storage.buckets(id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
    create table storage.objects(id uuid primary key default gen_random_uuid(), bucket_id text, name text);
    create function storage.foldername(name text) returns text[] language sql as $$ select string_to_array(name, '/') $$;
    -- Stand-in for the site admin check from 20261016000000_init.sql.
    create table public.admin_users(user_id uuid primary key);
    create function public.is_admin() returns boolean language sql stable security definer as $$
      select exists (select 1 from public.admin_users where user_id = auth.uid()) $$;
  `);
  await db.exec((await migration('20250101000001_initial_schema')).replace(/create extension[^;]*;/i, ''));
  // Supabase grants table rights to these roles by default; mirror that before
  // the migration so its revoke is what's under test.
  await db.exec(`alter default privileges in schema public grant all on tables to anon, authenticated, service_role;`);
  await db.exec(await migration('20261128000000_role_applications'));
  // Stand-ins for the hacker side of hub access from 20261020000000_application_decisions.sql.
  await db.exec(`
    alter table public.applications add column if not exists decision text;
    -- Supabase lets signed-in users call auth.uid(); has_hub_access() runs as them.
    grant usage on schema auth to authenticated;
    create function public.is_accepted(uid uuid) returns boolean language sql stable security definer set search_path = '' as $$
      select exists (select 1 from public.applications where user_id = uid and decision = 'accepted') $$;
  `);
  await db.exec(await migration('20261129000000_role_hub_access'));
  await db.exec(await migration('20261130000000_role_application_resume'));
  // Stand-ins for the dashboard tables whose policies 20261201000000 rewrites.
  await db.exec(`
    create table public.scavenger_items(id uuid primary key default gen_random_uuid());
    create table public.hardware_items(id uuid primary key default gen_random_uuid());
    create table public.checkin_tokens(user_id uuid);
    create table public.item_requests(user_id uuid, status text, reviewed_by uuid, reviewed_at timestamptz, admin_note text);
  `);
  await db.exec(await migration('20261201000000_team_finder_hackers_only'));
  await db.exec(await migration('20261202000000_judge_applications'));
  await db.exec(await migration('20261203000000_judge_sunday_available'));
  await db.exec(`insert into auth.users values ('${USER}'), ('${OTHER}'), ('${ADMIN}');
    insert into public.reg_admins(user_id) values ('${ADMIN}');
    set role service_role;`);
}, 30000);
beforeEach(async () => { await db.exec('truncate public.role_applications;'); });
afterAll(async () => { await db.close(); });

describe('role_applications', () => {
  it('lets one person hold a judge, a mentor and a volunteer application', async () => {
    await insert({ role: 'judge', judged_before: true, ...judgeAvailability });
    await insert({ role: 'mentor' });
    await insert({ role: 'volunteer' });
    const { rows } = await db.query<{ role: string; judged_before: boolean | null }>(
      'select role, judged_before from public.role_applications order by role');
    expect(rows).toEqual([
      { role: 'judge', judged_before: true },
      { role: 'mentor', judged_before: null },
      { role: 'volunteer', judged_before: null },
    ]);
  });

  it('refuses a second application for the same role', async () => {
    await insert({ role: 'volunteer' });
    await expect(insert({ role: 'volunteer' })).rejects.toThrow(/role_applications_one_per_role/);
  });

  it('refuses roles other than judge, mentor and volunteer', async () => {
    await expect(insert({ role: 'hacker' })).rejects.toThrow(/role_applications_role_check/);
  });

  it('refuses a reused submission id', async () => {
    await insert({ submission_id: 'same' });
    await expect(insert({ user_id: OTHER, submission_id: 'same' })).rejects.toThrow(/submission_id/);
  });

  it('stores Sunday for judges and availability blocks for everyone else', async () => {
    await insert({ role: 'judge', sunday_available: false, availability: null });
    await expect(insert({ role: 'judge', availability: null })).rejects.toThrow(/role_applications_availability_by_role/);
    await expect(insert({ role: 'judge', sunday_available: true })).rejects.toThrow(/role_applications_availability_by_role/);
    await expect(insert({ role: 'mentor', availability: null })).rejects.toThrow(/role_applications_availability_by_role/);
    await expect(insert({ role: 'volunteer', sunday_available: true })).rejects.toThrow(/role_applications_availability_by_role/);
  });

  it('refuses an empty availability list', async () => {
    await expect(insert({ availability: [] })).rejects.toThrow(/availability/);
  });

  it('shows applicants only their own rows', async () => {
    await insert({ user_id: USER });
    await insert({ user_id: OTHER, email: 'grace@example.com' });
    const rows = await asUser(USER, async () =>
      (await db.query<{ user_id: string }>('select user_id from public.role_applications')).rows);
    expect(rows).toEqual([{ user_id: USER }]);
  });

  it('shows admins every row', async () => {
    await insert({ user_id: USER });
    await insert({ user_id: OTHER, email: 'grace@example.com' });
    const rows = await asUser(ADMIN, async () =>
      (await db.query('select user_id from public.role_applications')).rows);
    expect(rows).toHaveLength(2);
  });

  it('never lets applicants write rows themselves', async () => {
    await insert({ user_id: USER });
    await asUser(USER, async () => {
      await expect(db.query(
        `insert into public.role_applications(user_id, email, role, submission_id, first_name, last_name, phone,
          otu_student, availability, tshirt_size, consent_coc, consent_privacy, consent_indemnification,
          consent_esignature, consent_mlh_coc, consent_mlh_share, indemnification_path)
         values ('${USER}', 'ada@example.com', 'volunteer', 'x', 'A', 'L', '1', false, '{a}', 'M',
          true, true, true, true, true, true, 'p')`,
      )).rejects.toThrow(/permission denied/);
    });
    await asUser(USER, async () => {
      await expect(db.query(`update public.role_applications set decision = 'accepted'`)).rejects.toThrow(/permission denied/);
    });
    await asUser(USER, async () => {
      await expect(db.query(`delete from public.role_applications`)).rejects.toThrow(/permission denied/);
    });
  });

  it('requires a resume from mentors and judges but not volunteers', async () => {
    await expect(insert({ role: 'mentor', resume_path: null })).rejects.toThrow(/role_applications_resume_required/);
    await expect(insert({ role: 'judge', resume_path: null, ...judgeAvailability })).rejects.toThrow(/role_applications_resume_required/);
    await insert({ role: 'volunteer', resume_path: null });
  });

  it('opens the dashboard for an accepted judge too', async () => {
    await insert({ role: 'judge', decision: 'accepted', ...judgeAvailability });
    const ok = await asUser(USER, async () =>
      (await db.query<{ ok: boolean }>('select public.has_dashboard_access() as ok')).rows[0].ok);
    expect(ok).toBe(true);
  });

  describe('hub access', () => {
    const check = (fn: string) => (uid: string) =>
      asUser(uid, async () => (await db.query<{ ok: boolean }>(`select public.${fn}() as ok`)).rows[0].ok);
    const access = check('has_dashboard_access');
    const teamAccess = check('has_hub_access');
    const hackerAccepted = (uid: string) =>
      asUser(uid, async () => (await db.query<{ ok: boolean }>(`select public.is_accepted('${uid}') as ok`)).rows[0].ok);

    it('opens the dashboard for an accepted mentor or volunteer', async () => {
      await insert({ role: 'volunteer', decision: 'accepted' });
      expect(await access(USER)).toBe(true);
    });

    it('keeps it closed while pending, waitlisted or rejected', async () => {
      expect(await access(USER)).toBe(false);
      await insert({ role: 'mentor' });
      expect(await access(USER)).toBe(false);
      await insert({ role: 'volunteer', decision: 'waitlisted' });
      expect(await access(USER)).toBe(false);
      await db.exec(`update public.role_applications set decision = 'rejected'`);
      expect(await access(USER)).toBe(false);
    });

    it("only counts the signed-in person's own acceptance", async () => {
      await insert({ role: 'mentor', decision: 'accepted' });
      expect(await access(OTHER)).toBe(false);
    });

    it('leaves the teammate finder to accepted hackers', async () => {
      await insert({ role: 'mentor', decision: 'accepted' });
      expect(await access(USER)).toBe(true);
      expect(await teamAccess(USER)).toBe(false);
      expect(await hackerAccepted(USER)).toBe(false);
    });

    it('still gives accepted hackers and admins both', async () => {
      // As the table owner with triggers off: the test's service_role has no grant on
      // applications, and its column guard only trusts the real service_role.
      await db.exec(`reset role; set session_replication_role = replica;
        insert into public.applications(user_id, email, decision) values ('${OTHER}', 'other@example.com', 'accepted');
        set session_replication_role = origin; set role service_role;`);
      try {
        expect(await access(OTHER)).toBe(true);
        expect(await teamAccess(OTHER)).toBe(true);
      } finally {
        await db.exec(`reset role; delete from public.applications where user_id = '${OTHER}'; set role service_role;`);
      }
      await db.exec(`reset role; insert into public.admin_users values ('${ADMIN}') on conflict do nothing; set role service_role;`);
      expect(await access(ADMIN)).toBe(true);
      expect(await teamAccess(ADMIN)).toBe(true);
    });
  });
});

