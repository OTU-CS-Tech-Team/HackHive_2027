import { PGlite } from '@electric-sql/pglite';
import { readFile } from 'node:fs/promises';
import { afterAll, beforeAll, beforeEach, afterEach, describe, expect, it } from 'vitest';

const db = new PGlite();
const user = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const setup = `
  create role anon nologin;
  create role authenticated nologin;
  create role service_role nologin bypassrls;
  create schema auth;
  create table auth.users(id uuid primary key);
  create function auth.uid() returns uuid language sql stable as $$
    select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid;
  $$;
  create table public.profiles (
    id uuid primary key references auth.users on delete cascade, email text, full_name text, school text,
    avatar_url text, github_url text, linkedin_url text, instagram_url text,
    looking_for_team boolean not null default false
  );
  create table public.applications(user_id uuid primary key,decision text);
  create table public.admin_users(user_id uuid primary key);
  create function public.is_admin() returns boolean language sql stable security definer set search_path='' as $$
    select exists(select 1 from public.admin_users where user_id=auth.uid());
  $$;
  create function public.is_accepted(uid uuid) returns boolean language sql stable security definer set search_path='' as $$
    select exists(select 1 from public.applications where user_id=uid and decision='accepted');
  $$;
  create function public.has_hub_access() returns boolean language sql stable set search_path='' as $$
    select public.is_admin() or public.is_accepted(auth.uid());
  $$;
  grant usage on schema auth,public to authenticated,anon,service_role;
  grant select,update on public.profiles to authenticated;
  alter table public.profiles enable row level security;
  create policy profiles_read on public.profiles for select to authenticated using (
    id=(select auth.uid()) or (looking_for_team and (select public.has_hub_access()) and public.is_accepted(id)) or (select public.is_admin())
  );
  create policy profiles_update on public.profiles for update to authenticated
    using(id=(select auth.uid())) with check(id=(select auth.uid()));
`;

async function asUser(n: number) {
  await db.exec(`reset role; set local role authenticated; select set_config('request.jwt.claim.sub','${user(n)}',true);`);
}
async function asOwner() { await db.exec('reset role;'); }
async function scalar<T = unknown>(sql: string): Promise<T> {
  return (await db.query<{ value: T }>(sql)).rows[0].value;
}
async function rejects(sql: string, message?: RegExp) {
  await db.exec('savepoint expected_failure;');
  try { await expect(db.query(sql)).rejects.toThrow(message); }
  finally { await db.exec('rollback to savepoint expected_failure; release savepoint expected_failure;'); }
}

beforeAll(async () => {
  await db.exec(setup);
  await db.exec(await readFile('supabase/migrations/20261023003437_teammate_slack_profile.sql', 'utf8'));
  await db.query(await readFile('supabase/migrations/20261024231211_teammate_discovery_and_recruiting.sql', 'utf8'));
  await db.exec(await readFile('supabase/migrations/20261230130000_team_owner_keeps_listing.sql', 'utf8'));
  for (let n = 1; n <= 3; n++) {
    await db.query(`insert into auth.users(id) values($1);`, [user(n)]);
    await db.query(
      `insert into public.profiles(id,email,full_name,school,slack_url,looking_for_team)
       values($1,$2,$3,'Ontario Tech','https://demo.slack.com/team/U123ABC',true);`,
      [user(n), `private-${n}@example.test`, `Hacker ${n}`],
    );
    await db.query(`insert into public.applications values($1,'accepted');`, [user(n)]);
  }
}, 30000);

beforeEach(async () => { await db.exec('begin;'); });
afterEach(async () => { await db.exec('reset role; rollback;'); });
afterAll(async () => { await db.close(); });

describe('team owner keeps listing after publishing', () => {
  it('keeps the owner looking_for_team when they publish a recruiting team', async () => {
    await asUser(1);
    await db.query(`insert into public.recruiting_teams(owner_id,name,pitch) values('${user(1)}','Owner team','Building with friends');`);
    expect((await db.query(`select looking_for_team,team_found from public.profiles where id='${user(1)}';`)).rows)
      .toEqual([{ looking_for_team: true, team_found: false }]);
    expect(await scalar<number>(`select count(*)::int as value from public.team_memberships where user_id='${user(1)}';`)).toBe(1);
  });

  it('lets the owner hide and show their listing while they own the team', async () => {
    await asUser(1);
    await db.query(`insert into public.recruiting_teams(owner_id,name,pitch) values('${user(1)}','Owner team','Building with friends');`);
    await db.query('select public.confirm_teammate_availability(false,false);');
    expect(await scalar<boolean>(`select looking_for_team as value from public.profiles where id='${user(1)}';`)).toBe(false);
    await db.query('select public.confirm_teammate_availability(true,false);');
    expect((await db.query(`select looking_for_team,team_found from public.profiles where id='${user(1)}';`)).rows)
      .toEqual([{ looking_for_team: true, team_found: false }]);
  });

  it('still hides non-owners who join someone else\'s team', async () => {
    await asUser(1);
    const team = await scalar<string>(
      `insert into public.recruiting_teams(owner_id,name,pitch) values('${user(1)}','Owner team','Building with friends') returning id as value;`,
    );
    await asUser(2);
    await db.query(`select public.request_team_join('${team}','I can contribute frontend skills and would love to build this.');`);
    const request = await scalar<string>(`select id as value from public.team_join_requests where team_id='${team}' and applicant_id='${user(2)}';`);
    await asUser(1);
    await db.query(`select public.review_team_join('${request}',true);`);
    await asOwner();
    expect((await db.query(`select looking_for_team,team_found from public.profiles where id='${user(2)}';`)).rows)
      .toEqual([{ looking_for_team: false, team_found: true }]);
    expect((await db.query(`select looking_for_team,team_found from public.profiles where id='${user(1)}';`)).rows)
      .toEqual([{ looking_for_team: true, team_found: false }]);
    await asUser(2);
    await rejects('select public.confirm_teammate_availability(true,false);', /Leave your current team/);
  });

  it('withdraws the owner\'s pending join requests to other teams when they publish', async () => {
    await asUser(3);
    await db.query(`insert into public.recruiting_teams(owner_id,name,pitch) values('${user(3)}','Other team','A different idea');`);
    const other = await scalar<string>(`select id as value from public.recruiting_teams where owner_id='${user(3)}';`);
    await asUser(1);
    await db.query(`select public.request_team_join('${other}','I can contribute frontend skills and would love to build this.');`);
    expect(await scalar<string>(`select status as value from public.team_join_requests where applicant_id='${user(1)}';`)).toBe('pending');
    await db.query(`insert into public.recruiting_teams(owner_id,name,pitch) values('${user(1)}','My team','Building with friends');`);
    expect(await scalar<string>(`select status as value from public.team_join_requests where applicant_id='${user(1)}';`)).toBe('withdrawn');
    expect(await scalar<boolean>(`select looking_for_team as value from public.profiles where id='${user(1)}';`)).toBe(true);
  });
});
