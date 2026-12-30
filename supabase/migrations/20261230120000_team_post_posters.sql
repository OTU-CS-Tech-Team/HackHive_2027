-- Team posts are their own opt-in. Publishing inserts the owner into
-- team_memberships (team_add_owner); team_internal.member_joined then sets
-- looking_for_team=false / team_found=true — intentional (solo hacker card
-- hides once you're on a team). So every recruiting poster is always hidden
-- from profiles_read / teammate_directory(). Hub users still need the
-- poster's name, avatar, and LinkedIn/GitHub/Instagram via this projection,
-- which ignores looking_for_team and only requires status='recruiting'.
-- Do not change those membership triggers.
--
-- APPLY TO PROD before/at merge of the app change that calls this RPC.
-- Idempotent: create or replace + revoke/grant only; no drops of existing objects.

create or replace function public.team_post_posters()
returns table (
  id uuid,
  full_name text,
  avatar_url text,
  linkedin_url text,
  github_url text,
  instagram_url text
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    p.id,
    p.full_name,
    p.avatar_url,
    p.linkedin_url,
    p.github_url,
    p.instagram_url
  from public.recruiting_teams as t
  join public.profiles as p on p.id = t.owner_id
  where
    public.has_hub_access()
    and t.status = 'recruiting'
  order by p.id;
$$;

revoke all on function public.team_post_posters() from public, anon;
grant execute on function public.team_post_posters() to authenticated;
