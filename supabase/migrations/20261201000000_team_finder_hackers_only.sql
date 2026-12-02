-- The teammate finder is for hackers. 20261129000000_role_hub_access widened
-- has_hub_access() to accepted mentors and volunteers, and every team policy
-- and function (browse, bookmarks, create, join requests) checks it, so they
-- could get into the finder.
--
-- has_hub_access() goes back to admins and accepted hackers, which every team
-- check already assumes. The rest of the dashboard (scavenger hunt, hardware,
-- passport check-in, item requests) moves to has_dashboard_access(), which also
-- lets in accepted mentors and volunteers.

create or replace function public.has_hub_access()
returns boolean
language sql
stable
set search_path = ''
as $$
  select public.is_admin() or public.is_accepted(auth.uid());
$$;

create or replace function public.has_dashboard_access()
returns boolean
language sql
stable
set search_path = ''
as $$
  select public.has_hub_access() or public.is_accepted_helper(auth.uid());
$$;

revoke all on function public.has_dashboard_access() from public;
grant execute on function public.has_dashboard_access() to authenticated;

drop policy if exists "scavenger_items_hub_read" on public.scavenger_items;
create policy "scavenger_items_hub_read" on public.scavenger_items
  for select to authenticated using ((select public.has_dashboard_access()));

drop policy if exists "hardware_items_hub_read" on public.hardware_items;
create policy "hardware_items_hub_read" on public.hardware_items
  for select to authenticated using ((select public.has_dashboard_access()));

drop policy if exists "checkin_tokens_insert_own" on public.checkin_tokens;
create policy "checkin_tokens_insert_own" on public.checkin_tokens
  for insert to authenticated with check (user_id = (select auth.uid()) and (select public.has_dashboard_access()));

drop policy if exists "item_requests_insert_own" on public.item_requests;
create policy "item_requests_insert_own" on public.item_requests
  for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and (select public.has_dashboard_access())
    and status = 'pending'
    and reviewed_by is null
    and reviewed_at is null
    and admin_note is null
  );
