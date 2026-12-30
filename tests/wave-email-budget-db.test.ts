import { PGlite } from '@electric-sql/pglite';
import { readFile } from 'node:fs/promises';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';

// Runs the release-waves + daily-budget migrations in isolated PostgreSQL.
const db = new PGlite();
const app = (n: number) => `00000000-0000-0000-0000-${String(n).padStart(12, '0')}`;
const ADMIN = 'aaaaaaaa-0000-0000-0000-000000000001';
const HACKER = 'bbbbbbbb-0000-0000-0000-000000000002';

beforeAll(async () => {
  await db.exec(`
    create role anon nologin; create role authenticated nologin; create role service_role nologin;
    create schema auth;
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
    create function public.is_admin() returns boolean language sql stable as $$ select coalesce(current_setting('test.admin', true), '') = 'on' $$;
    create table public.profiles(id uuid primary key);
    create table public.applications(
      id uuid primary key,
      status text not null,
      email text not null,
      first_name text,
      decision text check (decision in ('accepted', 'waitlisted', 'rejected'))
    );
    create function public.protect_application_decision() returns trigger language plpgsql set search_path = '' as $$
    begin
      if new.decision is distinct from (case when tg_op = 'UPDATE' then old.decision end)
         and auth.uid() is not null and not public.is_admin() then
        raise exception 'Only admins can set a decision';
      end if;
      return new;
    end;
    $$;
    create trigger applications_protect_decision before insert or update on public.applications
      for each row execute function public.protect_application_decision();
    alter table public.applications enable row level security;
    create policy admin_all on public.applications for all to authenticated using (public.is_admin()) with check (public.is_admin());
    grant select, update on public.applications to authenticated;
    grant usage on schema public, auth to anon, authenticated, service_role;
    grant select, insert, update, delete on public.profiles to authenticated;
    insert into public.profiles values ('${ADMIN}'), ('${HACKER}');
  `);
  await db.exec('alter default privileges in schema public grant all on tables to authenticated, anon;');
  for (const name of ['20261122000000_release_waves.sql', '20261212000000_wave_email_daily_budget.sql']) {
    const migration = await readFile(`supabase/migrations/${name}`, 'utf8');
    await db.exec(migration);
    await db.exec(migration); // safe to run twice
  }
}, 30000);

beforeEach(async () => {
  await db.exec('begin;');
});
afterEach(async () => {
  await db.exec('rollback;');
});
afterAll(async () => {
  await db.close();
});

async function asAdmin() {
  await db.exec(`set local role authenticated; set local test.uid = '${ADMIN}'; set local test.admin = 'on';`);
}
async function asHacker() {
  await db.exec(`set local role authenticated; set local test.uid = '${HACKER}'; set local test.admin = 'off';`);
}
async function asServiceRole() {
  await db.exec(`
    set local role service_role;
    set local test.uid = '';
    set local test.admin = 'off';
    select set_config('request.jwt.claim.role', 'service_role', true);
  `);
}

async function seedApps(count: number) {
  // Insert as the migration owner (not authenticated) — same as release-waves-db tests.
  const values = Array.from({ length: count }, (_, i) => {
    const n = i + 1;
    return `('${app(n)}', 'submitted', 'user${n}@test.com', 'User${n}', null)`;
  }).join(',\n');
  await db.exec(`insert into public.applications values ${values};`);
  await asAdmin();
}

const stage = (n: number, decision = 'accepted') =>
  db.exec(`insert into public.staged_decisions (application_id, decision, staged_by) values ('${app(n)}', '${decision}', '${ADMIN}');`);

const release = async () =>
  (await db.query<{ wave_id: number }>(`select wave_id from public.release_wave(false, now())`)).rows[0].wave_id;

const claim = async (wave: number, limit = 10) =>
  (await db.query<{ application_id: string }>(`select application_id from public.claim_wave_emails(${wave}, ${limit})`)).rows;

const claimPending = async (limit = 90) =>
  (
    await db.query<{ wave_id: number; application_id: string }>(
      `select wave_id, application_id from public.claim_pending_wave_emails(${limit})`,
    )
  ).rows;

const releaseClaim = (wave: number, applicationId: string) =>
  db.exec(`select public.release_wave_email_claim(${wave}, '${applicationId}');`);

describe('claim_wave_emails daily budget', () => {
  it('caps a claim at the remaining UTC-day budget of 90', async () => {
    await seedApps(95);
    for (let n = 1; n <= 95; n++) await stage(n);
    const wave = await release();

    const first = await claim(wave, 100);
    expect(first).toHaveLength(90);

    // 90 in-flight claims reserve the whole budget; nothing else is claimable today.
    expect(await claim(wave, 100)).toEqual([]);
  });

  it('subtracts already-sent emails from today’s budget', async () => {
    await seedApps(5);
    for (const n of [1, 2, 3, 4, 5]) await stage(n);
    const wave = await release();

    const claimed = await claim(wave, 3);
    expect(claimed).toHaveLength(3);
    for (const row of claimed) {
      await db.exec(
        `update public.wave_emails set sent_at = now(), claimed_at = null where application_id = '${row.application_id}';`,
      );
    }

    // 3 sent today → 87 remaining; 2 unsent left on the wave.
    expect((await claim(wave, 50)).map((row) => row.application_id).sort()).toEqual([app(4), app(5)].sort());
  });

  it('refunds attempts when a claim is released for quota', async () => {
    await seedApps(1);
    await stage(1);
    const wave = await release();
    await claim(wave, 1);

    const before = (
      await db.query<{ attempts: number }>(`select attempts from public.wave_emails where application_id = '${app(1)}'`)
    ).rows[0].attempts;
    expect(before).toBe(1);

    await releaseClaim(wave, app(1));

    const after = (
      await db.query<{ attempts: number; claimed_at: string | null }>(
        `select attempts, claimed_at from public.wave_emails where application_id = '${app(1)}'`,
      )
    ).rows[0];
    expect(after.attempts).toBe(0);
    expect(after.claimed_at).toBeNull();
  });

  it('lets the service role claim across waves for the cron', async () => {
    await seedApps(2);
    await stage(1);
    const first = await release();
    await stage(2);
    const second = await release();

    await asServiceRole();
    const rows = await claimPending(90);
    expect(rows.map((row) => row.application_id).sort()).toEqual([app(1), app(2)].sort());
    expect(new Set(rows.map((row) => row.wave_id))).toEqual(new Set([first, second]));
  });

  it('gives applicants nothing', async () => {
    await seedApps(1);
    await stage(1);
    const wave = await release();
    await asHacker();
    expect(await claim(wave)).toEqual([]);
    expect(await claimPending()).toEqual([]);
  });
});
