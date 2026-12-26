-- RSVP deadlines end at 11:59 PM Toronto time (on top of 20261209000000_rsvp.sql).
--
-- The deadline is still 7 days out, but it now runs to the end of that day
-- (23:59:59 in America/Toronto, the event's time zone) instead of the exact
-- minute they were accepted, so "Saturday, January 2" means all of Saturday.
-- Unanswered deadlines already set are moved to the end of their day.
--
-- Safe to run more than once, in a single transaction.

begin;

-- 7 days after p_from, at 11:59:59 PM Toronto time.
create or replace function public.rsvp_deadline_after(p_from timestamptz)
returns timestamptz
language sql
immutable
set search_path = ''
as $$
  select ((((p_from at time zone 'America/Toronto')::date + 7) + time '23:59:59') at time zone 'America/Toronto')
$$;

revoke all on function public.rsvp_deadline_after(timestamptz) from public, anon;

-- As in 20261209000000_rsvp.sql, with the end-of-day deadline.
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
    new.rsvp_deadline := coalesce(new.rsvp_deadline, public.rsvp_deadline_after(now()));
  elsif old.decision is distinct from 'accepted' then
    if new.rsvp is not distinct from old.rsvp then
      new.rsvp := null;
      new.rsvp_at := null;
    end if;
    new.rsvp_deadline := public.rsvp_deadline_after(now());
  end if;
  return new;
end;
$$;

-- Deadlines already handed out: same day, 11:59:59 PM Toronto time.
update public.applications
set rsvp_deadline = (((rsvp_deadline at time zone 'America/Toronto')::date + time '23:59:59') at time zone 'America/Toronto')
where decision = 'accepted'
  and rsvp is null
  and rsvp_deadline is not null
  and rsvp_deadline is distinct from (((rsvp_deadline at time zone 'America/Toronto')::date + time '23:59:59') at time zone 'America/Toronto');

commit;
