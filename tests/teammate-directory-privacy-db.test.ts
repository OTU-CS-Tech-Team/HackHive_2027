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
    avatar_url text, github_url text, linkedin_url text, instagram_url text, slack_url text,
    looking_for_team boolean not null default false,
    team_bio text not null default '',
    team_skills text[] not null default '{}',
    team_roles text[] not null default '{}',
    team_seeking text[] not null default '{}',
    team_interests text[] not null default '{}',
    team_goal text, team_experience text,
    team_found boolean not null default false,
    team_confirmed_at timestamptz
  );
  create table public.applications(user_id uuid primary key, decision text);
  create table public.admin_users(user_id uuid primary key);
  create table public.teammate_bookmarks (
    id uuid primary key default gen_random_uuid(),
    owner_id uuid not null references public.profiles(id) on delete cascade,
    target_id uuid not null references public.profiles(id) on delete cascade,
    saved boolean not null default false,
    reached_out boolean not null default false,
    unique(owner_id,target_id), check(owner_id <> target_id)
  );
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
  grant select,update,insert on public.profiles to authenticated;
  grant select,insert,update on public.teammate_bookmarks to authenticated;
  grant execute on function public.has_hub_access() to authenticated;
  grant execute on function public.is_accepted(uuid) to authenticated;
  grant execute on function public.is_admin() to authenticated;
  alter table public.profiles enable row level security;
  alter table public.teammate_bookmarks enable row level security;
  create policy profiles_read on public.profiles for select to authenticated using (
    id=(select auth.uid()) or (looking_for_team and (select public.has_hub_access()) and public.is_accepted(id)) or (select public.is_admin())
  );
  create policy profiles_update on public.profiles for update to authenticated
    using(id=(select auth.uid())) with check(id=(select auth.uid()));
  create policy bookmarks_own on public.teammate_bookmarks for all to authenticated
    using(owner_id=(select auth.uid())) with check(owner_id=(select auth.uid()));
  create function public.set_teammate_bookmark(p_target uuid,p_saved boolean default null,p_reached_out boolean default null)
  returns void language plpgsql security invoker set search_path='' as $$
  begin
    if not public.has_hub_access() or p_target=auth.uid() then raise exception 'Invalid teammate'; end if;
    if not exists(select 1 from public.profiles where id=p_target and looking_for_team) then
      raise exception 'This hacker is no longer listed';
    end if;
    insert into public.teammate_bookmarks(owner_id,target_id,saved,reached_out)
      values(auth.uid(),p_target,coalesce(p_saved,false),coalesce(p_reached_out,false))
      on conflict(owner_id,target_id) do update set
        saved=coalesce(p_saved,teammate_bookmarks.saved),
        reached_out=coalesce(p_reached_out,teammate_bookmarks.reached_out);
  end;
  $$;
  revoke all on function public.set_teammate_bookmark(uuid,boolean,boolean) from public,anon;
  grant execute on function public.set_teammate_bookmark(uuid,boolean,boolean) to authenticated;
`;

async function asUser(n: number) {
  await db.exec(`reset role; set local role authenticated; select set_config('request.jwt.claim.sub','${user(n)}',true);`);
}
async function asOwner() { await db.exec('reset role;'); }
async function rejects(sql: string, message?: RegExp) {
  await db.exec('savepoint expected_failure;');
  try { await expect(db.query(sql)).rejects.toThrow(message); }
  finally { await db.exec('rollback to savepoint expected_failure; release savepoint expected_failure;'); }
}

beforeAll(async () => {
  await db.exec(setup);
  for (let n = 1; n <= 3; n++) {
    await db.query(`insert into auth.users(id) values($1);`, [user(n)]);
    await db.query(
      `insert into public.profiles(id,email,full_name,school,slack_url,looking_for_team,team_bio,team_skills,team_roles,team_goal)
       values($1,$2,$3,'Ontario Tech','https://demo.slack.com/team/U123ABC',true,'Campus map','{Figma}','{Design}','learn');`,
      [user(n), `private-${n}@example.test`, `Hacker ${n}`],
    );
    await db.query(`insert into public.applications values($1,$2);`, [user(n), n === 3 ? 'rejected' : 'accepted']);
  }
  await db.query(`insert into public.admin_users values($1);`, [user(1)]);
  await db.exec(await readFile('supabase/migrations/20261208000000_teammate_directory_privacy.sql', 'utf8'));
}, 30000);

beforeEach(async () => { await db.exec('begin;'); });
afterEach(async () => { await db.exec('reset role; rollback;'); });
afterAll(async () => { await db.close(); });

describe('teammate directory privacy', () => {
  it('hides other listed profiles from direct profiles selects, including email', async () => {
    await asUser(2);
    expect((await db.query(`select id, email from public.profiles where id='${user(1)}';`)).rows).toEqual([]);
    expect((await db.query(`select id from public.profiles where looking_for_team`)).rows).toEqual([{ id: user(2) }]);
  });

  it('lets admins keep reading other profiles', async () => {
    await asUser(1);
    expect((await db.query(`select email from public.profiles where id='${user(2)}';`)).rows).toEqual([{ email: 'private-2@example.test' }]);
  });

  it('returns only safe directory columns through teammate_directory', async () => {
    await asUser(2);
    type DirectoryRow = { id: string; full_name: string; school: string; total_count: number | string };
    const result = await db.query<DirectoryRow>(`select * from public.teammate_directory(0, 500);`);
    expect(result.rows).toHaveLength(1);
    expect(result.rows[0]).toMatchObject({
      id: user(1),
      full_name: 'Hacker 1',
      school: 'Ontario Tech',
    });
    expect(Number(result.rows[0].total_count)).toBe(1);
    expect(result.rows[0]).not.toHaveProperty('email');
    expect(Object.keys(result.rows[0]).sort()).toEqual([
      'avatar_url', 'full_name', 'github_url', 'id', 'instagram_url', 'linkedin_url', 'school', 'slack_url',
      'team_bio', 'team_confirmed_at', 'team_experience', 'team_found', 'team_goal', 'team_interests',
      'team_roles', 'team_seeking', 'team_skills', 'total_count',
    ].sort());
  });

  it('excludes rejected applicants and the caller from the directory', async () => {
    await asUser(2);
    const ids = (await db.query<{ id: string }>(`select id from public.teammate_directory(0, 500);`)).rows.map(row => row.id);
    expect(ids).toEqual([user(1)]);
    expect(ids).not.toContain(user(2));
    expect(ids).not.toContain(user(3));
  });

  it('denies anon execute on the directory and bookmark functions', async () => {
    expect(await db.query<{ value: boolean }>(
      `select has_function_privilege('anon','public.teammate_directory(integer,integer)','execute') as value;`,
    ).then(r => r.rows[0].value)).toBe(false);
    await db.exec('set local role anon;');
    await rejects(`select * from public.teammate_directory(0, 10);`, /permission denied/);
    await rejects(`select public.set_teammate_bookmark('${user(1)}',true,null);`, /permission denied/);
  });

  it('keeps bookmarking working after profiles_read no longer exposes listed rows', async () => {
    await asUser(2);
    await db.query(`select public.set_teammate_bookmark('${user(1)}',true,null);`);
    expect((await db.query('select target_id, saved from public.teammate_bookmarks;')).rows).toEqual([
      { target_id: user(1), saved: true },
    ]);
    await asOwner();
    await db.query(`update public.profiles set looking_for_team=false where id='${user(1)}';`);
    await asUser(2);
    await rejects(`select public.set_teammate_bookmark('${user(1)}',false,null);`, /no longer listed/);
  });
});
