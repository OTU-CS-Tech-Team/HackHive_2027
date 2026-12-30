-- Team posts are their own opt-in for contact. Hub users need the poster's
-- name, avatar, and LinkedIn/GitHub/Instagram even when looking_for_team is
-- false (manual hide, or pre-20261230130000 rows). This projection ignores
-- looking_for_team and only requires recruiting_teams.status='recruiting'.
-- See also 20261230130000_team_owner_keeps_listing.sql (owners stay listed
-- on publish; this RPC remains required when they hide manually).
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
