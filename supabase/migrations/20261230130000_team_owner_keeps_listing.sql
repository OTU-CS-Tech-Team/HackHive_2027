-- Behavior change (owner Umad, explicit OK): publishing a team must NOT hide
-- the poster's hacker card. Stay visible unless they change it themselves.
--
-- Replaces ONLY these functions (create or replace). Same security
-- definer/invoker, search_path, and revoke/grant posture as before.
-- No table/column/constraint/policy changes, no drops, no data backfill.
-- Existing posters already hidden can re-toggle visible themselves.
--
-- APPLY TO PROD before/at merge (after 20261230120000_team_post_posters.sql).

-- Owners joining their own team (team_add_owner → membership insert): leave
-- looking_for_team / team_found alone. Still withdraw their pending join
-- requests to other teams — publishing commits them to leading this roster.
-- Non-owners joining someone else's team: unchanged (hide + team_found + withdraw).
create or replace function team_internal.member_joined() returns trigger
language plpgsql security definer set search_path='' as $$
declare
  is_owner boolean;
begin
  if not (public.is_accepted(new.user_id) or exists(select 1 from public.admin_users where user_id=new.user_id)) then
    raise exception 'This hacker no longer has accepted-hacker access';
  end if;
  select exists(
    select 1 from public.recruiting_teams t
    where t.id = new.team_id and t.owner_id = new.user_id
  ) into is_owner;
  if not is_owner then
    update public.profiles set looking_for_team=false,team_found=true where id=new.user_id;
  end if;
  update public.team_join_requests set status='withdrawn' where applicant_id=new.user_id and status='pending';
  return new;
end;
$$;
revoke all on function team_internal.member_joined() from public,anon,authenticated;

-- Only memberships on teams the user does NOT own force the listing closed.
-- Team owners may keep or toggle looking_for_team freely.
create or replace function public.team_profile_availability_guard() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
  if exists(
    select 1
    from public.team_memberships m
    join public.recruiting_teams t on t.id = m.team_id
    where m.user_id = new.id and t.owner_id is distinct from new.id
  ) then
    new.looking_for_team=false; new.team_found=true;
  elsif new.team_found and not old.team_found then
    new.looking_for_team=false;
  elsif new.looking_for_team then
    new.team_found=false;
    if not old.looking_for_team or new.team_confirmed_at is distinct from old.team_confirmed_at then
      new.team_confirmed_at=clock_timestamp();
    end if;
  end if;
  return new;
end;
$$;

-- Block "go visible" only when the caller joined someone else's team.
-- Owning a recruiting post alone must not block listing.
create or replace function public.confirm_teammate_availability(p_listed boolean,p_found boolean default false)
returns void language plpgsql security invoker set search_path='' as $$
begin
  if not public.has_hub_access() then raise exception 'Accepted hacker access required'; end if;
  if p_listed and exists(
    select 1
    from public.team_memberships m
    join public.recruiting_teams t on t.id = m.team_id
    where m.user_id = auth.uid() and t.owner_id is distinct from auth.uid()
  ) then
    raise exception 'Leave your current team before making your listing available';
  end if;
  if p_listed and not exists(select 1 from public.profiles where id=auth.uid() and
    coalesce(slack_url,github_url,linkedin_url,instagram_url) is not null) then
    raise exception 'Add a connection link before making your profile discoverable';
  end if;
  update public.profiles set looking_for_team=p_listed,team_found=p_found and not p_listed,
    team_confirmed_at=case when p_listed then clock_timestamp() else team_confirmed_at end where id=auth.uid();
end;
$$;
revoke all on function public.confirm_teammate_availability(boolean,boolean) from public,anon;
grant execute on function public.confirm_teammate_availability(boolean,boolean) to authenticated;
