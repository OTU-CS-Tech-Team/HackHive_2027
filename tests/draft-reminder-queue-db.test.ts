import { PGlite } from '@electric-sql/pglite';
import { readFile } from 'node:fs/promises';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';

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
      first_name text
    );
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
  const migration = await readFile('supabase/migrations/20261211000000_draft_reminder_queue.sql', 'utf8');
  await db.exec(migration);
  await db.exec(migration); // safe to run twice
}, 30000);

beforeEach(async () => {
  await db.exec('begin;');
  await db.exec(`
    insert into public.applications values
      ('${app(1)}', 'draft', 'one@test.com', 'One'),
      ('${app(2)}', 'draft', 'two@test.com', 'Two'),
      ('${app(3)}', 'submitted', 'three@test.com', 'Three');
    insert into public.draft_reminder_runs (id, recipients, sent_by)
      values ('33333333-0000-0000-0000-000000000001', 3, '${ADMIN}');
  `);
  await asAdmin();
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
async function asAnon() {
  await db.exec(`set local role anon; set local test.uid = ''; set local test.admin = 'off';`);
}
async function asServiceRole() {
  await db.exec(`
    set local role service_role;
    set local test.uid = '';
    set local test.admin = 'off';
    select set_config('request.jwt.claim.role', 'service_role', true);
  `);
}

const RUN = '33333333-0000-0000-0000-000000000001';

describe('draft_reminder_queue migration', () => {
  it('lets admins queue recipients and claim pending rows without duplicates', async () => {
    await db.exec(`
      insert into public.draft_reminder_queue (run_id, application_id) values
        ('${RUN}', '${app(1)}'),
        ('${RUN}', '${app(2)}');
    `);

    const first = await db.query<{ id: string; application_id: string }>(
      `select id, application_id from public.claim_draft_reminder_queue(1)`,
    );
    expect(first.rows).toHaveLength(1);
    expect([app(1), app(2)]).toContain(first.rows[0].application_id);

    const second = await db.query<{ application_id: string }>(`select application_id from public.claim_draft_reminder_queue(75)`);
    expect(second.rows).toHaveLength(1);
    expect(second.rows[0].application_id).not.toBe(first.rows[0].application_id);
    expect([app(1), app(2)]).toContain(second.rows[0].application_id);

    const empty = await db.query(`select * from public.claim_draft_reminder_queue(75)`);
    expect(empty.rows).toHaveLength(0);
  });

  it('lets the service role claim pending rows', async () => {
    await db.exec(`insert into public.draft_reminder_queue (run_id, application_id) values ('${RUN}', '${app(1)}')`);
    await asServiceRole();
    const claimed = await db.query<{ application_id: string }>(`select application_id from public.claim_draft_reminder_queue(75)`);
    expect(claimed.rows.map((row) => row.application_id)).toEqual([app(1)]);
  });

  it('refuses claim_draft_reminder_queue for non-admins and anon', async () => {
    await db.exec(`insert into public.draft_reminder_queue (run_id, application_id) values ('${RUN}', '${app(1)}')`);

    await asHacker();
    await db.exec('savepoint refuse_hacker');
    await expect(db.query(`select * from public.claim_draft_reminder_queue(75)`)).rejects.toThrow(/Admins only/i);
    await db.exec('rollback to savepoint refuse_hacker');

    await asAnon();
    await db.exec('savepoint refuse_anon');
    await expect(db.query(`select * from public.claim_draft_reminder_queue(75)`)).rejects.toThrow(/Admins only|permission denied/i);
    await db.exec('rollback to savepoint refuse_anon');

    await asAdmin();
    const stillPending = await db.query<{ n: number }>(
      `select count(*)::int as n from public.draft_reminder_queue where status = 'pending'`,
    );
    expect(stillPending.rows[0].n).toBe(1);
  });

  it('keeps the queue admin-only under RLS', async () => {
    await db.exec(`insert into public.draft_reminder_queue (run_id, application_id) values ('${RUN}', '${app(1)}')`);
    await asHacker();
    const visible = await db.query(`select * from public.draft_reminder_queue`);
    expect(visible.rows).toHaveLength(0);
  });

  it('enforces one queue row per application per run', async () => {
    await db.exec(`insert into public.draft_reminder_queue (run_id, application_id) values ('${RUN}', '${app(1)}')`);
    await expect(
      db.exec(`insert into public.draft_reminder_queue (run_id, application_id) values ('${RUN}', '${app(1)}')`),
    ).rejects.toThrow(/duplicate|unique/i);
  });

  it('increments run counters from queue status changes', async () => {
    await db.exec(`insert into public.draft_reminder_queue (run_id, application_id) values ('${RUN}', '${app(1)}')`);
    await db.exec(`
      update public.draft_reminder_queue
      set status = 'sent', sent_at = now(), claimed_at = null
      where application_id = '${app(1)}'
    `);
    const run = await db.query<{ sent: number; skipped: number; failed: number }>(
      `select sent, skipped, failed from public.draft_reminder_runs where id = '${RUN}'`,
    );
    expect(run.rows[0]).toEqual({ sent: 1, skipped: 0, failed: 0 });
  });

  it('refuses to claim more than the remaining UTC-day budget', async () => {
    await db.exec('reset role');
    for (let i = 10; i < 85; i++) {
      await db.exec(`insert into public.applications values ('${app(i)}', 'draft', 'a${i}@test.com', 'A')`);
    }
    await db.exec(`
      insert into public.draft_reminder_queue (run_id, application_id, status, sent_at)
      select '${RUN}', id, 'sent', now()
      from public.applications
      where id >= '${app(10)}' and id < '${app(85)}';
      insert into public.draft_reminder_queue (run_id, application_id) values ('${RUN}', '${app(1)}');
    `);
    await asAdmin();
    const claimed = await db.query(`select * from public.claim_draft_reminder_queue(75)`);
    expect(claimed.rows).toHaveLength(0);
  });

  it('reserves in-flight claims against the daily budget', async () => {
    await db.exec('reset role');
    for (let i = 10; i < 84; i++) {
      await db.exec(`insert into public.applications values ('${app(i)}', 'submitted', 'a${i}@test.com', 'A')`);
    }
    await db.exec(`
      insert into public.draft_reminder_queue (run_id, application_id, claimed_at)
      select '${RUN}', id, now()
      from public.applications
      where id >= '${app(10)}' and id < '${app(84)}';
      insert into public.draft_reminder_queue (run_id, application_id) values
        ('${RUN}', '${app(1)}'),
        ('${RUN}', '${app(2)}');
    `);
    await asAdmin();
    const claimed = await db.query<{ application_id: string }>(`select application_id from public.claim_draft_reminder_queue(75)`);
    expect(claimed.rows).toHaveLength(1);
  });

  it('starts a run and snapshots drafts in one RPC', async () => {
    await db.exec(`update public.draft_reminder_runs set started_at = now() - interval '2 days' where id = '${RUN}'`);
    const started = await db.query<{ ok: boolean; code: string; queued: number; run_id: string }>(
      `select ok, code, queued, run_id from public.start_draft_reminder_run()`,
    );
    expect(started.rows[0]).toMatchObject({ ok: true, code: 'ok', queued: 2 });
    const queued = await db.query<{ n: number }>(
      `select count(*)::int as n from public.draft_reminder_queue where run_id = '${started.rows[0].run_id}'`,
    );
    expect(queued.rows[0].n).toBe(2);
  });

  it('refuses start_draft_reminder_run while a cooldown is active', async () => {
    const started = await db.query<{ ok: boolean; code: string }>(`select ok, code from public.start_draft_reminder_run()`);
    expect(started.rows[0]).toMatchObject({ ok: false, code: 'cooldown' });
  });

  it('refuses start_draft_reminder_run for non-admins', async () => {
    await asHacker();
    await db.exec('savepoint refuse_start');
    await expect(db.query(`select * from public.start_draft_reminder_run()`)).rejects.toThrow(/Admins only/i);
    await db.exec('rollback to savepoint refuse_start');
  });

  it('does not alter draft_reminder_runs columns', async () => {
    const columns = await db.query<{ column_name: string }>(`
      select column_name from information_schema.columns
      where table_schema = 'public' and table_name = 'draft_reminder_runs'
      order by column_name
    `);
    expect(columns.rows.map((row) => row.column_name)).toEqual([
      'failed',
      'id',
      'recipients',
      'sent',
      'sent_by',
      'skipped',
      'started_at',
    ]);
  });
});
