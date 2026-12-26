import { PGlite } from '@electric-sql/pglite';
import { readFile } from 'node:fs/promises';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';

// RSVPs (20261209000000_rsvp.sql) on top of blind review and release waves,
// in isolated PostgreSQL, never the shared project.
const db = new PGlite();
const app = (n: number) => `00000000-0000-0000-0000-${String(n).padStart(12, '0')}`;
const user = (n: number) => `cccccccc-0000-0000-0000-${String(n).padStart(12, '0')}`;
const ADMIN = 'aaaaaaaa-0000-0000-0000-000000000001';

beforeAll(async () => {
  await db.exec(`
    create role anon nologin; create role authenticated nologin; create role service_role nologin;
    create schema auth;
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
    create function public.is_admin() returns boolean language sql stable as $$
      select coalesce(nullif(current_setting('test.admin', true), ''), 'false')::boolean;
    $$;
    create table public.profiles(id uuid primary key);
    create table public.applications(id uuid primary key, user_id uuid, status text not null, email text not null default 'x@test.com',
      first_name text, decision text check (decision in ('accepted', 'waitlisted', 'rejected')), university text, year_of_study text,
      submitted_at timestamptz);
    alter table public.applications enable row level security;
    create policy admin_all on public.applications for all to authenticated using (public.is_admin()) with check (public.is_admin());
    create policy own_read on public.applications for select to authenticated using (user_id = auth.uid());
    create policy own_update on public.applications for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
    grant usage on schema public, auth to anon, authenticated, service_role;
    grant select, update on public.applications to authenticated;
    insert into public.profiles values ('${ADMIN}');
  `);
  await db.exec('alter default privileges in schema public grant all on tables to authenticated, anon;');
  for (const file of [
    '20261118000000_hive_scores',
    '20261121000000_blind_review',
    '20261122000000_release_waves',
    '20261123000000_review_decisions',
    '20261124000000_staged_clock_and_votes',
    '20261209000000_rsvp',
    '20261209000000_rsvp', // safe to run twice
    '20261210000000_rsvp_end_of_day',
    '20261210000000_rsvp_end_of_day', // safe to run twice
    '20261211000000_rsvp_deadline_grant',
  ]) {
    await db.exec(await readFile(`supabase/migrations/${file}.sql`, 'utf8'));
  }
}, 30000);

beforeEach(async () => {
  await db.exec('begin;');
  await db.exec(`insert into public.applications (id, user_id, status, submitted_at, university, year_of_study)
    select ('00000000-0000-0000-0000-' || lpad(n::text, 12, '0'))::uuid, ('cccccccc-0000-0000-0000-' || lpad(n::text, 12, '0'))::uuid,
      'submitted', now() - (20 - n) * interval '1 minute', 'McMaster University', '3'
    from generate_series(1, 6) n;
    update public.review_settings set otu_seats = 0, lower_years_seats = 0, general_seats = 5;`);
});
afterEach(async () => {
  await db.exec('rollback;');
});
afterAll(async () => {
  await db.close();
});

const asAdmin = () => db.exec(`set local role authenticated; set local test.uid = '${ADMIN}'; set local test.admin = 'true';`);
const asHacker = (n: number) => db.exec(`set local role authenticated; set local test.uid = '${user(n)}'; set local test.admin = 'false';`);
const asOwner = () => db.exec(`reset role; set local test.uid = ''; set local test.admin = 'false';`);

async function release(...accepted: number[]) {
  await asOwner();
  for (const n of accepted) await db.exec(`insert into public.staged_decisions (application_id, decision) values ('${app(n)}', 'accepted');`);
  await asAdmin();
  await db.query('select * from public.release_wave(false, clock_timestamp())');
}

async function rsvp(n: number, answer: string) {
  await asHacker(n);
  return (await db.query<{ rsvp_application: string }>('select public.rsvp_application($1)', [answer])).rows[0].rsvp_application;
}

type Row = { decision: string | null; rsvp: string | null; rsvp_at: string | null; rsvp_deadline: Date | null; days: number | null };
async function row(n: number) {
  await asOwner();
  return (
    await db.query<Row>(
      `select decision, rsvp, rsvp_at, rsvp_deadline, extract(epoch from rsvp_deadline - now()) / 86400 as days from public.applications where id = $1`,
      [app(n)],
    )
  ).rows[0];
}

async function isAccepted(n: number) {
  await asOwner();
  return (await db.query<{ ok: boolean }>('select public.is_accepted($1) as ok', [user(n)])).rows[0].ok;
}

async function counts() {
  await asAdmin();
  const { rows } = await db.query<{ pool: string; filled: number }>('select pool, filled from public.review_pool_counts()');
  return Object.fromEntries(rows.map((r) => [r.pool, r.filled]));
}

describe('release', () => {
  it('gives a newly accepted hacker until 11:59 PM Toronto time, 7 days out', async () => {
    await release(1);
    const accepted = await row(1);
    expect(accepted).toMatchObject({ decision: 'accepted', rsvp: null, rsvp_at: null });
    const [{ local, expected }] = (
      await db.query<{ local: string; expected: string }>(
        `select to_char(rsvp_deadline at time zone 'America/Toronto', 'YYYY-MM-DD HH24:MI:SS') as local,
                to_char((now() at time zone 'America/Toronto')::date + 7, 'YYYY-MM-DD') || ' 23:59:59' as expected
         from public.applications where id = $1`,
        [app(1)],
      )
    ).rows;
    expect(local).toBe(expected);
    expect(Number(accepted.days)).toBeGreaterThan(7);
    expect(Number(accepted.days)).toBeLessThan(8);
  });

  it('moves a deadline already handed out to the end of its day', async () => {
    await release(1);
    await db.exec(`reset role; update public.applications set rsvp_deadline = '2027-01-02 09:53:00-05' where id = '${app(1)}';`);
    // The migration again, without its own begin/commit so the test's transaction still rolls back.
    const migration = await readFile('supabase/migrations/20261210000000_rsvp_end_of_day.sql', 'utf8');
    await db.exec(migration.replace(/^(begin|commit);$/gm, ''));
    const [{ local }] = (
      await db.query<{ local: string }>(
        `select to_char(rsvp_deadline at time zone 'America/Toronto', 'YYYY-MM-DD HH24:MI:SS') as local from public.applications where id = $1`,
        [app(1)],
      )
    ).rows;
    expect(local).toBe('2027-01-02 23:59:59');
  });

  it('keeps hackers out of the hub until they confirm', async () => {
    await release(1);
    expect(await isAccepted(1)).toBe(false);
    expect(await rsvp(1, 'confirmed')).toBe('confirmed');
    expect(await isAccepted(1)).toBe(true);
  });
});

describe('rsvp_application', () => {
  it('confirms, then lets them back out', async () => {
    await release(1);
    expect(await rsvp(1, 'confirmed')).toBe('confirmed');
    expect((await row(1)).rsvp_at).not.toBeNull();
    expect(await rsvp(1, 'confirmed')).toBe('unchanged');
    expect(await rsvp(1, 'declined')).toBe('declined');
    expect(await isAccepted(1)).toBe(false);
  });

  it('treats declining as final', async () => {
    await release(1);
    expect(await rsvp(1, 'declined')).toBe('declined');
    expect(await rsvp(1, 'confirmed')).toBe('already_declined');
    expect((await row(1)).rsvp).toBe('declined');
  });

  it('only answers an accepted application', async () => {
    await asOwner();
    await db.exec(`update public.applications set decision = 'waitlisted' where id = '${app(2)}';`);
    expect(await rsvp(2, 'confirmed')).toBe('not_accepted');
    expect(await rsvp(3, 'confirmed')).toBe('not_accepted');
    expect((await row(2)).rsvp).toBeNull();
  });

  it('refuses an unknown answer', async () => {
    await release(1);
    await expect(rsvp(1, 'maybe')).rejects.toThrow(/Unknown answer/);
  });

  it('needs a signed-in hacker', async () => {
    await asOwner();
    await expect(db.query("select public.rsvp_application('confirmed')")).rejects.toThrow(/Not signed in/);
  });
});

describe('protection', () => {
  it("won't let hackers write their own RSVP", async () => {
    await release(1);
    await asHacker(1);
    await expect(db.exec(`update public.applications set rsvp = 'confirmed' where id = '${app(1)}';`)).rejects.toThrow(/RSVP through your dashboard/);
  });

  it("won't let hackers move their own deadline", async () => {
    await release(1);
    await asHacker(1);
    await expect(db.exec(`update public.applications set rsvp_deadline = now() + interval '1 year' where id = '${app(1)}';`)).rejects.toThrow(
      /RSVP through your dashboard/,
    );
  });

  it('lets admins fix an RSVP by hand', async () => {
    await release(1);
    await asAdmin();
    await db.exec(`update public.applications set rsvp = 'confirmed', rsvp_at = now() where id = '${app(1)}';`);
    expect((await row(1)).rsvp).toBe('confirmed');
  });
});

describe('decision changes', () => {
  it('clears the RSVP when someone is moved off accepted, and starts fresh if they come back', async () => {
    await release(1);
    await rsvp(1, 'declined');
    await asAdmin();
    await db.exec(`update public.applications set decision = 'waitlisted' where id = '${app(1)}';`);
    expect(await row(1)).toMatchObject({ decision: 'waitlisted', rsvp: null, rsvp_at: null, rsvp_deadline: null });
    await asAdmin();
    await db.exec(`update public.applications set decision = 'accepted' where id = '${app(1)}';`);
    const back = await row(1);
    expect(back).toMatchObject({ decision: 'accepted', rsvp: null });
    expect(back.rsvp_deadline).not.toBeNull();
  });

  it('keeps an RSVP set in the same statement (the demo seed script)', async () => {
    await asOwner();
    await db.exec(`update public.applications set decision = 'accepted', rsvp = 'confirmed', rsvp_at = now() where id = '${app(1)}';`);
    expect((await row(1)).rsvp).toBe('confirmed');
    expect(await isAccepted(1)).toBe(true);
  });

  it('never leaves an RSVP on someone who is not accepted', async () => {
    await asOwner();
    await db.exec(`update public.applications set rsvp = 'confirmed' where id = '${app(2)}';`);
    expect((await row(2)).rsvp).toBeNull();
  });
});

describe('review_pool_counts', () => {
  it('frees the seat of a hacker who declines', async () => {
    await release(1, 2, 3);
    expect(await counts()).toEqual({ otu: 0, lower_years: 0, general: 3 });
    await rsvp(2, 'declined');
    expect(await counts()).toEqual({ otu: 0, lower_years: 0, general: 2 });
  });

  it('frees a blind review seat too', async () => {
    await asOwner();
    await db.exec(`insert into public.review_outcomes (application_id, outcome, pool) values ('${app(4)}', 'accepted', 'general');`);
    await release(4);
    expect(await counts()).toEqual({ otu: 0, lower_years: 0, general: 1 });
    await rsvp(4, 'declined');
    expect(await counts()).toEqual({ otu: 0, lower_years: 0, general: 0 });
  });
});
