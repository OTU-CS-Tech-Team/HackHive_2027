-- Accepted hackers RSVP before they get the hacker dashboard.
--
-- 1. applications.rsvp: null (not answered), 'confirmed' or 'declined', with
--    when they answered and the deadline (7 days from the moment they were
--    accepted). Only accepted applications have any of it: moving someone onto
--    accepted (release_wave(), or an admin by hand) starts a fresh 7 days, and
--    moving them off clears it. Nothing expires on its own: admins see who's
--    overdue on the Confirmed Hackers page and decide.
-- 2. Hackers can't write these columns. rsvp_application() is the only way
--    they answer: not answered -> confirmed or declined, confirmed -> declined.
--    Declined is final (their seat goes back to the pools).
-- 3. is_accepted() now means "accepted and confirmed", so has_hub_access()
--    (teammate finder, teams) and has_dashboard_access() (schedule, passport,
--    hardware, hunt) only let hackers in once they've confirmed. Accepted
--    mentors, judges and volunteers are unchanged (is_accepted_helper()).
-- 4. review_pool_counts() stops counting declined hackers, so their seats can
--    be filled from the waitlist.
--
-- Hackers who were accepted before this migration have to RSVP too: they get
-- 7 days from when it runs.
-- Safe to run more than once, in a single transaction.

begin;

-- Columns ----------------------------------------------------------------------

alter table public.applications
  add column if not exists rsvp text,
  add column if not exists rsvp_at timestamptz,
  add column if not exists rsvp_deadline timestamptz;

alter table public.applications drop constraint if exists applications_rsvp_check;
alter table public.applications
  add constraint applications_rsvp_check check (rsvp is null or rsvp in ('confirmed', 'declined'));

alter table public.applications drop constraint if exists applications_rsvp_needs_accept;
alter table public.applications
  add constraint applications_rsvp_needs_accept
  check (decision is not distinct from 'accepted' or (rsvp is null and rsvp_at is null and rsvp_deadline is null));

-- Accepted before this migration: 7 days from now.
update public.applications
set rsvp_deadline = now() + interval '7 days'
where decision = 'accepted' and rsvp_deadline is null;

create index if not exists applications_accepted_rsvp_idx
  on public.applications (rsvp) where decision = 'accepted';

-- Only rsvp_application(), admins and the service role change them --------------
-- Inside rsvp_application() (security definer) current_user is the function's
-- owner, so a hacker's own request (current_user = authenticated) is the only
-- thing refused. Fires before applications_rsvp_state (triggers run by name),
-- so it sees just what the caller asked for.

create or replace function public.protect_application_rsvp()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (
    new.rsvp is distinct from (case when tg_op = 'UPDATE' then old.rsvp end)
    or new.rsvp_at is distinct from (case when tg_op = 'UPDATE' then old.rsvp_at end)
    or new.rsvp_deadline is distinct from (case when tg_op = 'UPDATE' then old.rsvp_deadline end)
  ) and current_user in ('authenticated', 'anon') and not coalesce(public.is_admin(), false) then
    raise exception 'RSVP through your dashboard';
  end if;
  return new;
end;
$$;

drop trigger if exists applications_protect_rsvp on public.applications;
create trigger applications_protect_rsvp
  before insert or update on public.applications
  for each row execute function public.protect_application_rsvp();

-- Keep the RSVP in step with the decision --------------------------------------
-- Onto accepted: a fresh 7 days, not answered (unless whoever made the change
-- set the RSVP in the same statement, e.g. the demo seed script). Off accepted:
-- cleared.

create or replace function public.sync_application_rsvp()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.decision is distinct from 'accepted' then
    new.rsvp := null;
    new.rsvp_at := null;
    new.rsvp_deadline := null;
  elsif tg_op = 'INSERT' then
    new.rsvp_deadline := coalesce(new.rsvp_deadline, now() + interval '7 days');
  elsif old.decision is distinct from 'accepted' then
    if new.rsvp is not distinct from old.rsvp then
      new.rsvp := null;
      new.rsvp_at := null;
    end if;
    new.rsvp_deadline := now() + interval '7 days';
  end if;
  return new;
end;
$$;

drop trigger if exists applications_rsvp_state on public.applications;
create trigger applications_rsvp_state
  before insert or update on public.applications
  for each row execute function public.sync_application_rsvp();

-- rsvp_application ---------------------------------------------------------------
-- The signed-in hacker answers for their own accepted application. Returns what
-- happened: confirmed | declined | unchanged (they already gave that answer) |
-- already_declined (declined is final) | not_accepted (nothing to answer).

create or replace function public.rsvp_application(p_answer text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_app public.applications%rowtype;
begin
  if v_uid is null then
    raise exception 'Not signed in' using errcode = '42501';
  end if;
  if p_answer is null or p_answer not in ('confirmed', 'declined') then
    raise exception 'Unknown answer %', p_answer using errcode = '22023';
  end if;

  select * into v_app from public.applications a where a.user_id = v_uid for update;
  if not found or v_app.status <> 'submitted' or v_app.decision is distinct from 'accepted' then
    return 'not_accepted';
  end if;
  if v_app.rsvp = 'declined' then
    return 'already_declined';
  end if;
  if v_app.rsvp is not distinct from p_answer then
    return 'unchanged';
  end if;

  update public.applications a set rsvp = p_answer, rsvp_at = now() where a.id = v_app.id;
  return p_answer;
end;
$$;

revoke all on function public.rsvp_application(text) from public, anon;
grant execute on function public.rsvp_application(text) to authenticated;

-- Access -------------------------------------------------------------------------
-- security definer: hackers can't read other people's applications.

create or replace function public.is_accepted(uid uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.applications
    where user_id = uid and decision = 'accepted' and rsvp = 'confirmed'
  );
$$;

revoke all on function public.is_accepted(uuid) from public;
grant execute on function public.is_accepted(uuid) to authenticated;

-- review_pool_counts -------------------------------------------------------------
-- As in 20261123000000_review_decisions.sql, but a hacker who declined holds no
-- seat. (Nobody can stage them back onto accepted: they already have it.)

create or replace function public.review_pool_counts()
returns table (pool text, filled int, target int)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_settings public.review_settings%rowtype;
  v_otu int;
  v_lower int;
  v_general int;
  v_app record;
begin
  if not coalesce(public.is_admin(), false) then
    raise exception 'Admins only' using errcode = '42501';
  end if;
  select * into v_settings from public.review_settings where id = 1;

  select
    count(*) filter (where o.pool = 'otu'),
    count(*) filter (where o.pool = 'lower_years'),
    count(*) filter (where o.pool = 'general')
  into v_otu, v_lower, v_general
  from public.review_outcomes o
  join public.applications a on a.id = o.application_id
  left join public.staged_decisions sd on sd.application_id = o.application_id
  where o.outcome = 'accepted' and o.pool is not null
    and a.status = 'submitted'
    and coalesce(sd.decision, a.decision, 'accepted') = 'accepted'
    and a.rsvp is distinct from 'declined';

  for v_app in
    select a.university, a.year_of_study
    from public.applications a
    left join public.staged_decisions sd on sd.application_id = a.id
    where a.status = 'submitted'
      and coalesce(sd.decision, a.decision) = 'accepted'
      and a.rsvp is distinct from 'declined'
      and not exists (
        select 1 from public.review_outcomes o
        where o.application_id = a.id and o.outcome = 'accepted' and o.pool is not null
      )
    -- Released first (oldest submission first), then staged in staging order.
    order by sd.staged_at nulls first, a.submitted_at nulls last, a.id
  loop
    if public.review_is_otu(v_app.university) and v_otu < v_settings.otu_seats then
      v_otu := v_otu + 1;
    elsif public.review_is_lower_year(v_app.year_of_study) and v_lower < v_settings.lower_years_seats then
      v_lower := v_lower + 1;
    else
      v_general := v_general + 1;
    end if;
  end loop;

  return query values
    ('otu'::text, v_otu, v_settings.otu_seats),
    ('lower_years'::text, v_lower, v_settings.lower_years_seats),
    ('general'::text, v_general, v_settings.general_seats);
end;
$$;

revoke all on function public.review_pool_counts() from public, anon;
grant execute on function public.review_pool_counts() to authenticated;

commit;
