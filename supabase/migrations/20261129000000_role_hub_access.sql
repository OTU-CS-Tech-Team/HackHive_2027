-- Accepted mentors and volunteers get the same dashboard as accepted hackers:
-- schedule, passport and check-in, hardware, scavenger hunt, points shop.
-- has_hub_access() gates all of those, so it now counts an accepted
-- role_applications row too.
--
-- is_accepted() stays hacker-only on purpose: it decides who is listed in the
-- teammate finder and who can join a team, and mentors and volunteers don't hack.

-- security definer: users can't read other people's applications.
create or replace function public.is_accepted_helper(uid uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.role_applications where user_id = uid and decision = 'accepted');
$$;

create or replace function public.has_hub_access()
returns boolean
language sql
stable
set search_path = ''
as $$
  select public.is_admin() or public.is_accepted(auth.uid()) or public.is_accepted_helper(auth.uid());
$$;

revoke all on function public.is_accepted_helper(uuid) from public;
grant execute on function public.is_accepted_helper(uuid) to authenticated;
