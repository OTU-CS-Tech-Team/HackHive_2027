import { PGlite } from '@electric-sql/pglite';
import { readFile } from 'node:fs/promises';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';

// Runs release-waves + draft-reminder-queue + shared-budget migrations in isolated PostgreSQL.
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
    create table public.draft_reminder_runs (
      id uuid primary key default gen_random_uuid(),
      started_at timestamptz not null default now(),
      sent_by uuid references public.profiles on delete set null,
      recipients int not null check (recipients >= 0),
      sent int not null default 0 check (sent >= 0),
      failed int not null default 0 check (failed >= 0),
      skipped int not null default 0 check (skipped >= 0)
    );
    alter table public.applications enable row level security;
    create policy admin_all on public.applications for all to authenticated using (public.is_admin()) with check (public.is_admin());
    grant select, update on public.applications to authenticated;
    grant usage on schema public, auth to anon, authenticated, service_role;
    grant select, insert, update, delete on public.profiles to authenticated;
    grant select, insert, update on public.draft_reminder_runs to authenticated;
    insert into public.profiles values ('${ADMIN}'), ('${HACKER}');
  `);
  await db.exec('alter default privileges in schema public grant all on tables to authenticated, anon;');
  for (const name of [
    '20261122000000_release_waves.sql',
    '20261211000000_draft_reminder_queue.sql',
    '20261212000000_wave_email_daily_budget.sql',
  ]) {
    const migration = await readFile(`supabase/migrations/${name}`, 'utf8');
    await db.exec(migration);
    await db.exec(migration); // safe to run twice
  }
}, 60000);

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

const claimBudgeted = async (wave: number, limit = 10, includeAmbiguous = false) =>
  (
    await db.query<{ application_id: string; attempts: number; ambiguous: boolean }>(
      `select application_id, attempts, ambiguous from public.claim_wave_emails_budgeted(${wave}, ${limit}, ${includeAmbiguous})`,
    )
  ).rows;

const claimPending = async (limit = 90) =>
  (
    await db.query<{ wave_id: number; application_id: string }>(
      `select wave_id, application_id from public.claim_pending_wave_emails(${limit})`,
    )
  ).rows;

const releaseClaim = (wave: number, applicationId: string) =>
  db.exec(`select public.release_wave_email_claim(${wave}, '${applicationId}');`);

const markAmbiguous = (wave: number, applicationId: string) =>
  db.exec(`select public.mark_wave_email_ambiguous(${wave}, '${applicationId}');`);

describe('shared Resend daily budget', () => {
  it('caps wave claims at the shared 90 remaining after draft reminders', async () => {
    await seedApps(5);
    for (const n of [1, 2, 3, 4, 5]) await stage(n);
    const wave = await release();

    // 88 draft reminders already sent today → only 2 shared slots left.
    await db.exec('reset role;');
    const run = (await db.query<{ id: string }>(`
      insert into public.draft_reminder_runs (recipients, sent_by) values (88, '${ADMIN}') returning id;
    `)).rows[0].id;
    for (let i = 0; i < 88; i++) {
      const id = `cccccccc-0000-0000-0000-${String(i + 1).padStart(12, '0')}`;
      await db.exec(`
        insert into public.applications (id, status, email, first_name, decision)
        values ('${id}', 'draft', 'd${i}@test.com', 'D${i}', null)
        on conflict (id) do nothing;
        insert into public.draft_reminder_queue (id, run_id, application_id, status, sent_at)
        values (gen_random_uuid(), '${run}', '${id}', 'sent', now());
      `);
    }
    await asAdmin();

    expect(await claimBudgeted(wave, 10)).toHaveLength(2);
    expect(await claimBudgeted(wave, 10)).toEqual([]);
  });

  it('refunds attempts when a claim is released for quota', async () => {
    await seedApps(1);
    await stage(1);
    const wave = await release();
    await claimBudgeted(wave, 1);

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

  it('keeps ambiguous rows out of the cron claim', async () => {
    await seedApps(2);
    await stage(1);
    await stage(2);
    const wave = await release();
    await claimBudgeted(wave, 2);
    await db.exec(`update public.wave_emails set claimed_at = null;`);
    await markAmbiguous(wave, app(1));

    await asServiceRole();
    const rows = await claimPending(90);
    expect(rows.map((row) => row.application_id)).toEqual([app(2)]);
  });

  it('lets an admin Retry include ambiguous rows', async () => {
    await seedApps(1);
    await stage(1);
    const wave = await release();
    await markAmbiguous(wave, app(1));

    expect(await claimBudgeted(wave, 1, false)).toEqual([]);
    expect((await claimBudgeted(wave, 1, true)).map((row) => row.application_id)).toEqual([app(1)]);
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
    expect(await claimBudgeted(wave)).toEqual([]);
    expect(await claimPending()).toEqual([]);
  });

  it('does not replace the original claim_wave_emails function', async () => {
    await seedApps(1);
    await stage(1);
    const wave = await release();
    // Original invoker function still exists and has no budget awareness in its body
    // from the first migration — calling it as admin still works for compatibility.
    const { rows } = await db.query<{ application_id: string }>(
      `select application_id from public.claim_wave_emails(${wave}, 10)`,
    );
    expect(rows).toHaveLength(1);
  });

  it('does not write wave_email_dispatch on claim alone', async () => {
    await seedApps(2);
    await stage(1);
    await stage(2);
    const wave = await release();
    await claimBudgeted(wave, 2);

    const { rows } = await db.query<{ n: number }>(`select count(*)::int as n from public.wave_email_dispatch`);
    expect(rows[0].n).toBe(0);
  });

  it('deletes non-ambiguous dispatch when a never-sent claim is released', async () => {
    await seedApps(2);
    await stage(1);
    await stage(2);
    const wave = await release();
    await claimBudgeted(wave, 2);
    await db.exec(`select public.ensure_wave_email_dispatch(${wave}, '${app(1)}');`);
    await db.exec(`select public.ensure_wave_email_dispatch(${wave}, '${app(2)}');`);

    await releaseClaim(wave, app(2));

    const { rows } = await db.query<{ application_id: string }>(
      `select application_id from public.wave_email_dispatch order by application_id`,
    );
    expect(rows.map((row) => row.application_id)).toEqual([app(1)]);
  });

  it('keeps ambiguous dispatch rows when release runs after markAmbiguous', async () => {
    await seedApps(1);
    await stage(1);
    const wave = await release();
    await claimBudgeted(wave, 1);
    await markAmbiguous(wave, app(1));
    // markAmbiguous already cleared claimed_at; release is a no-op on wave_emails
    // but must not delete the ambiguous dispatch row.
    await releaseClaim(wave, app(1));

    const { rows } = await db.query<{ ambiguous_at: string | null }>(
      `select ambiguous_at from public.wave_email_dispatch where application_id = '${app(1)}'`,
    );
    expect(rows).toHaveLength(1);
    expect(rows[0].ambiguous_at).toBeTruthy();
  });

  it('returns was_ambiguous so admin Retry can use a manual idempotency key', async () => {
    await seedApps(1);
    await stage(1);
    const wave = await release();
    await markAmbiguous(wave, app(1));

    const rows = await claimBudgeted(wave, 1, true);
    expect(rows).toEqual([{ application_id: app(1), attempts: 1, ambiguous: true }]);
  });

  it('keeps ambiguous_at through an admin Retry claim and release so cron cannot resend', async () => {
    await seedApps(2);
    await stage(1);
    await stage(2);
    const wave = await release();
    await markAmbiguous(wave, app(1));

    const claimed = await claimBudgeted(wave, 2, true);
    expect(claimed.map((row) => row.application_id).sort()).toEqual([app(1), app(2)].sort());
    expect(claimed.find((row) => row.application_id === app(1))?.ambiguous).toBe(true);

    // Ambiguous flag must still be set after claim (not cleared until sent_at).
    const afterClaim = (
      await db.query<{ ambiguous_at: string | null }>(
        `select ambiguous_at from public.wave_email_dispatch where application_id = '${app(1)}'`,
      )
    ).rows[0];
    expect(afterClaim.ambiguous_at).toBeTruthy();

    // Handed back unsent (deadline/429 path) — release must keep the flag.
    await releaseClaim(wave, app(1));
    await releaseClaim(wave, app(2));

    const afterRelease = (
      await db.query<{ ambiguous_at: string | null }>(
        `select ambiguous_at from public.wave_email_dispatch where application_id = '${app(1)}'`,
      )
    ).rows[0];
    expect(afterRelease.ambiguous_at).toBeTruthy();

    await asServiceRole();
    const cron = await claimPending(90);
    expect(cron.map((row) => row.application_id)).toEqual([app(2)]);
  });

  it('revokes client EXECUTE on resend_shared_budget_remaining', async () => {
    await asAdmin();
    const { rows } = await db.query<{ ok: boolean }>(`
      select has_function_privilege('authenticated', 'public.resend_shared_budget_remaining()', 'execute') as ok
    `);
    expect(rows[0].ok).toBe(false);

    await expect(db.query(`select public.resend_shared_budget_remaining()`)).rejects.toThrow();
  });

  it('revokes anon EXECUTE on new email-budget helpers', async () => {
    const helpers = [
      'public.resend_shared_budget_remaining()',
      'public.claim_wave_emails_budgeted(bigint, integer, boolean)',
      'public.claim_pending_wave_emails(integer)',
      'public.release_wave_email_claim(bigint, uuid)',
      'public.ensure_wave_email_dispatch(bigint, uuid)',
      'public.mark_wave_email_ambiguous(bigint, uuid)',
      'public.clear_wave_email_dispatch(bigint, uuid)',
      'public.claim_draft_reminder_queue_shared(integer)',
      'public.start_draft_reminder_run_shared()',
    ];
    for (const fn of helpers) {
      const { rows } = await db.query<{ ok: boolean }>(
        `select has_function_privilege('anon', '${fn}', 'execute') as ok`,
      );
      expect(rows[0].ok, fn).toBe(false);
    }
  });
});
