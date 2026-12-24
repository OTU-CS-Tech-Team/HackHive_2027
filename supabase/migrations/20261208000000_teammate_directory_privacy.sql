-- Teammate finder must not expose private profile columns (email, etc.) via RLS.
-- Directory reads go through a security-definer projection of safe LFG fields only.

drop policy "profiles_read" on public.profiles;
create policy "profiles_read" on public.profiles
  for select to authenticated
  using (
    id = (select auth.uid())
    or (select public.is_admin())
  );

-- Safe directory page for /dashboard/team. Same gate as the old looking_for_team
-- RLS branch: caller has hub access, target is listed and accepted. Never returns
-- email or other private columns.
create or replace function public.teammate_directory(
  p_offset integer default 0,
  p_limit integer default 500
)
returns table (
  id uuid,
  full_name text,
  school text,
  avatar_url text,
  github_url text,
  linkedin_url text,
  instagram_url text,
  slack_url text,
  team_bio text,
  team_skills text[],
  team_roles text[],
  team_seeking text[],
  team_interests text[],
  team_goal text,
  team_experience text,
  team_found boolean,
  team_confirmed_at timestamptz,
  total_count bigint
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    p.id,
    p.full_name,
    p.school,
    p.avatar_url,
    p.github_url,
    p.linkedin_url,
    p.instagram_url,
    p.slack_url,
    p.team_bio,
    p.team_skills,
    p.team_roles,
    p.team_seeking,
    p.team_interests,
    p.team_goal,
    p.team_experience,
    p.team_found,
    p.team_confirmed_at,
    count(*) over() as total_count
  from public.profiles as p
  where
    public.has_hub_access()
    and p.looking_for_team
    and public.is_accepted(p.id)
    and p.id is distinct from (select auth.uid())
  order by p.id
  offset greatest(coalesce(p_offset, 0), 0)
  limit least(greatest(coalesce(p_limit, 500), 1), 500);
$$;

revoke all on function public.teammate_directory(integer, integer) from public, anon;
grant execute on function public.teammate_directory(integer, integer) to authenticated;

-- Bookmarking checked looking_for_team under the old profiles_read branch.
-- After narrowing RLS, that exists() would always miss other users' rows, so
-- re-run the check as security definer with the same directory gate.
create or replace function public.set_teammate_bookmark(
  p_target uuid,
  p_saved boolean default null,
  p_reached_out boolean default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.has_hub_access() or p_target = (select auth.uid()) then
    raise exception 'Invalid teammate';
  end if;
  if not exists (
    select 1
    from public.profiles as p
    where p.id = p_target
      and p.looking_for_team
      and public.is_accepted(p.id)
  ) then
    raise exception 'This hacker is no longer listed';
  end if;
  insert into public.teammate_bookmarks(owner_id, target_id, saved, reached_out)
    values (
      (select auth.uid()),
      p_target,
      coalesce(p_saved, false),
      coalesce(p_reached_out, false)
    )
  on conflict (owner_id, target_id) do update set
    saved = coalesce(p_saved, public.teammate_bookmarks.saved),
    reached_out = coalesce(p_reached_out, public.teammate_bookmarks.reached_out);
end;
$$;

revoke all on function public.set_teammate_bookmark(uuid, boolean, boolean) from public, anon;
grant execute on function public.set_teammate_bookmark(uuid, boolean, boolean) to authenticated;
