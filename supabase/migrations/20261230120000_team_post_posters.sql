-- Team posts are their own opt-in. Hub users must see the poster's name,
-- avatar, and contact links even when the poster has looking_for_team=false
-- (hacker card hidden). profiles_read and teammate_directory() intentionally
-- hide those rows; this projection is scoped to owners of recruiting teams.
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
