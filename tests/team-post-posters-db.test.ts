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
  create table public.recruiting_teams (
    id uuid primary key default gen_random_uuid(),
    owner_id uuid not null unique references public.profiles(id) on delete cascade,
    name text not null,
    pitch text not null,
    roles_needed text[] not null default '{}',
    interests text[] not null default '{}',
    goal text not null default 'both',
    capacity integer not null default 4,
    status text not null default 'recruiting' check(status in ('recruiting','closed')),
    created_at timestamptz not null default now()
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
  grant select on public.recruiting_teams to authenticated;
  grant execute on function public.has_hub_access() to authenticated;
  grant execute on function public.is_accepted(uuid) to authenticated;
  grant execute on function public.is_admin() to authenticated;
  alter table public.profiles enable row level security;
  alter table public.recruiting_teams enable row level security;
  create policy profiles_read on public.profiles for select to authenticated using (
    id=(select auth.uid()) or (select public.is_admin())
  );
  create policy profiles_update on public.profiles for update to authenticated
    using(id=(select auth.uid())) with check(id=(select auth.uid()));
  create policy teams_hub_read on public.recruiting_teams for select to authenticated
    using((select public.has_hub_access()));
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
  await db.exec(await readFile('supabase/migrations/20261208000000_teammate_directory_privacy.sql', 'utf8'));
  await db.exec(await readFile('supabase/migrations/20261230120000_team_post_posters.sql', 'utf8'));
  for (let n = 1; n <= 3; n++) {
    await db.query(`insert into auth.users(id) values($1);`, [user(n)]);
    await db.query(
      `insert into public.profiles(id,email,full_name,school,avatar_url,linkedin_url,looking_for_team,team_bio,team_skills,team_roles,team_goal)
       values($1,$2,$3,'Ontario Tech',$4,$5,$6,'Campus map','{Figma}','{Design}','learn');`,
      [
        user(n),
        `private-${n}@example.test`,
        `Hacker ${n}`,
        n === 1 ? 'https://cdn.example.test/avatar-1.png' : null,
        n === 1 ? 'https://www.linkedin.com/in/hacker1' : 'https://www.linkedin.com/in/hacker2',
        n === 1 ? false : true,
      ],
    );
    await db.query(`insert into public.applications values($1,$2);`, [user(n), n === 3 ? 'rejected' : 'accepted']);
  }
  await db.query(
    `insert into public.recruiting_teams(owner_id,name,pitch,status) values($1,'flacko jordy','ermmm win !','recruiting');`,
    [user(1)],
  );
}, 30000);

beforeEach(async () => { await db.exec('begin;'); });
afterEach(async () => { await db.exec('reset role; rollback;'); });
afterAll(async () => { await db.close(); });

describe('team_post_posters()', () => {
  it('lets another hub user read poster contact, name, and avatar when looking_for_team is false', async () => {
    await asUser(2);
    expect((await db.query(`select id from public.profiles where id='${user(1)}';`)).rows).toEqual([]);
    expect((await db.query(`select id from public.teammate_directory(0, 500);`)).rows).toEqual([]);

    type PosterRow = {
      id: string; full_name: string; avatar_url: string | null;
      linkedin_url: string | null; github_url: string | null; instagram_url: string | null;
    };
    const result = await db.query<PosterRow>(`select * from public.team_post_posters();`);
    expect(result.rows).toEqual([{
      id: user(1),
      full_name: 'Hacker 1',
      avatar_url: 'https://cdn.example.test/avatar-1.png',
      linkedin_url: 'https://www.linkedin.com/in/hacker1',
      github_url: null,
      instagram_url: null,
    }]);
    expect(result.rows[0]).not.toHaveProperty('email');
    expect(Object.keys(result.rows[0]).sort()).toEqual([
      'avatar_url', 'full_name', 'github_url', 'id', 'instagram_url', 'linkedin_url',
    ].sort());
  });

  it('omits closed team owners and returns nothing without hub access', async () => {
    await asOwner();
    await db.query(`update public.recruiting_teams set status='closed' where owner_id='${user(1)}';`);
    await asUser(2);
    expect((await db.query(`select * from public.team_post_posters();`)).rows).toEqual([]);

    await asOwner();
    await db.query(`update public.recruiting_teams set status='recruiting' where owner_id='${user(1)}';`);
    await asUser(3);
    expect((await db.query(`select * from public.team_post_posters();`)).rows).toEqual([]);
  });

  it('denies anon execute on team_post_posters', async () => {
    expect(await db.query<{ value: boolean }>(
      `select has_function_privilege('anon','public.team_post_posters()','execute') as value;`,
    ).then(r => r.rows[0].value)).toBe(false);
    await db.exec('set local role anon;');
    await rejects(`select * from public.team_post_posters();`, /permission denied/);
  });

  it('is safe to re-apply (idempotent create or replace + grants)', async () => {
    await asOwner();
    await db.exec(await readFile('supabase/migrations/20261230120000_team_post_posters.sql', 'utf8'));
    await asUser(2);
    expect((await db.query(`select full_name from public.team_post_posters();`)).rows).toEqual([{ full_name: 'Hacker 1' }]);
  });
});
