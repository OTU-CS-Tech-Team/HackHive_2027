import { PGlite } from '@electric-sql/pglite';
import { readFile } from 'node:fs/promises';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';

// Exercise the actual migration in isolated PostgreSQL, never the shared project.
const db = new PGlite();
const APP = '22222222-2222-2222-2222-222222222222';
const HACKER = '11111111-1111-1111-1111-111111111111';

beforeAll(async () => {
  await db.exec(`
    create role anon nologin; create role authenticated nologin;
    create schema auth;
    create function auth.uid() returns uuid language sql stable as $$
      select nullif(current_setting('test.uid',true),'')::uuid;
    $$;
    create function public.is_admin() returns boolean language sql stable as $$
      select coalesce(current_setting('test.admin',true),'false')::boolean;
    $$;
    create table public.profiles(id uuid primary key);
    create table public.applications(id uuid primary key, user_id uuid, decision text, rsvp text);
    insert into public.profiles values ('${HACKER}');
    insert into public.applications values ('${APP}', '${HACKER}', 'accepted', 'confirmed');
    grant usage on schema public, auth to anon, authenticated;
    grant select on public.applications to authenticated;
    create publication supabase_realtime;
  `);
  await db.exec(await readFile('supabase/migrations/20261222000000_attendance.sql', 'utf8'));
}, 30000);
beforeEach(async () => { await db.exec('begin;'); });
afterEach(async () => { await db.exec('rollback;'); });
afterAll(async () => { await db.close(); });

const as = (role: string, admin: boolean, uid = '') =>
  db.exec(`set local role ${role}; select set_config('test.admin','${admin}',true), set_config('test.uid','${uid}',true);`);
const checkIn = () => db.exec(`insert into public.attendance(application_id) values ('${APP}');`);

describe('attendance', () => {
  it('lets admins check someone in once, and records who did it', async () => {
    await as('authenticated', true, HACKER);
    await checkIn();
    const { rows } = await db.query<{ checked_in_by: string }>('select checked_in_by from public.attendance');
    expect(rows).toEqual([{ checked_in_by: HACKER }]);
    await expect(checkIn()).rejects.toThrow(/duplicate key/);
  });

  it('stops hackers checking themselves in or reading the list', async () => {
    await db.exec(`reset role; insert into public.attendance(application_id) values ('${APP}');`);
    await as('authenticated', false, HACKER);
    expect((await db.query('select * from public.attendance')).rows).toEqual([]);
    await expect(checkIn()).rejects.toThrow(/row-level security/);
  });

  it('only takes accepted hackers, but can undo one whose decision changed', async () => {
    await as('authenticated', true, HACKER);
    await checkIn();
    await db.exec(`reset role; update public.applications set decision = 'waitlisted'; set local role authenticated;`);
    expect((await db.query('delete from public.attendance returning application_id')).rows).toHaveLength(1);
    await expect(checkIn()).rejects.toThrow(/row-level security/);
  });

  it.each(['declined', null])('refuses an accepted hacker whose RSVP is %s', async (rsvp) => {
    await db.query('update public.applications set rsvp = $1', [rsvp]);
    await as('authenticated', true, HACKER);
    await expect(checkIn()).rejects.toThrow(/row-level security/);
  });

  it('publishes changes for live sync, and can run twice', async () => {
    await db.exec(await readFile('supabase/migrations/20261222000000_attendance.sql', 'utf8'));
    const { rows } = await db.query("select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'attendance'");
    expect(rows).toHaveLength(1);
  });

  it('is off limits signed out', async () => {
    await as('anon', false);
    await expect(checkIn()).rejects.toThrow(/permission denied/);
  });
});
