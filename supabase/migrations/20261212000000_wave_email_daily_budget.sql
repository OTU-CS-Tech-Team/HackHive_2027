-- Shared Resend free-plan budget (100/UTC day) for decision-wave emails and draft
-- reminders. Purely additive: creates new tables and functions only. Does not
-- alter or replace wave_emails, draft_reminder_queue, claim_wave_emails,
-- claim_draft_reminder_queue, start_draft_reminder_run, or any other existing
-- object. Cap is 90 shared so ~10 stay free for confirmation emails.
--
-- Creates:
--   public.wave_email_dispatch
--   public.resend_email_caller_allowed()
--   public.resend_shared_budget_remaining()  (no client EXECUTE grant)
--   public.claim_wave_emails_budgeted(bigint, int, boolean)
--   public.claim_pending_wave_emails(int)
--   public.release_wave_email_claim(bigint, uuid)
--   public.ensure_wave_email_dispatch(bigint, uuid)
--   public.mark_wave_email_ambiguous(bigint, uuid)
--   public.clear_wave_email_dispatch(bigint, uuid)
--   public.claim_draft_reminder_queue_shared(int)
--   public.start_draft_reminder_run_shared()
--
-- Safe to run more than once, in a single transaction.

begin;

-- Tracks first attempt / ambiguous sends so cron never auto-retries past Resend's
-- 24h idempotency window when sent_at was never recorded.
create table if not exists public.wave_email_dispatch (
  wave_id bigint not null references public.release_waves (id) on delete cascade,
  application_id uuid not null references public.applications (id) on delete cascade,
  first_attempt_at timestamptz not null default now(),
  ambiguous_at timestamptz,
  primary key (wave_id, application_id)
);

alter table public.wave_email_dispatch enable row level security;

drop policy if exists "wave_email_dispatch_admin_read" on public.wave_email_dispatch;
create policy "wave_email_dispatch_admin_read" on public.wave_email_dispatch
  for select to authenticated using ((select public.is_admin()));

revoke all on table public.wave_email_dispatch from public, anon;
grant select on table public.wave_email_dispatch to authenticated;
grant select, insert, update, delete on table public.wave_email_dispatch to service_role;

create or replace function public.resend_email_caller_allowed()
returns boolean
language sql
stable
set search_path = ''
as $$
  select coalesce((select public.is_admin()), false)
    or coalesce(current_setting('request.jwt.claim.role', true), '') = 'service_role';
$$;

-- Remaining shared UTC-day budget (90) after counting sent + in-flight rows from
-- both wave_emails and draft_reminder_queue.
create or replace function public.resend_shared_budget_remaining()
returns int
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  day_start timestamptz := (date_trunc('day', now() at time zone 'utc') at time zone 'utc');
  sent_count int;
  inflight int;
begin
  if not public.resend_email_caller_allowed() then
    raise exception 'Admins only';
  end if;

  select
    (
      select count(*)::int from public.wave_emails
      where sent_at is not null and sent_at >= day_start
    )
    +
    (
      select count(*)::int from public.draft_reminder_queue
      where status = 'sent' and sent_at is not null and sent_at >= day_start
    )
  into sent_count;

  select
    (
      select count(*)::int from public.wave_emails
      where sent_at is null
        and claimed_at is not null
        and claimed_at >= now() - interval '2 minutes'
    )
    +
    (
      select count(*)::int from public.draft_reminder_queue
      where status = 'pending'
        and claimed_at is not null
        and claimed_at >= now() - interval '10 minutes'
    )
  into inflight;

  return greatest(0, 90 - sent_count - inflight);
end;
$$;

-- Claim unsent emails for one wave under the shared budget. p_include_ambiguous
-- lets an admin Retry force rows the cron skips (past idempotency / ambiguous).
-- Does not write wave_email_dispatch: that happens only when a send is attempted.
-- Does not clear ambiguous_at: that stays set until a confirmed sent_at so a
-- handed-back Retry cannot fall back into the nightly cron and double-send.
create or replace function public.claim_wave_emails_budgeted(
  p_wave_id bigint,
  p_limit int,
  p_include_ambiguous boolean default false
)
returns table (
  application_id uuid,
  decision text,
  email text,
  first_name text,
  attempts int,
  ambiguous boolean
)
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  remaining int;
  claim_limit int;
begin
  if not public.resend_email_caller_allowed() then
    return;
  end if;

  if p_wave_id is null or p_limit is null or p_limit < 1 then
    return;
  end if;

  perform pg_advisory_xact_lock(hashtext('public.resend_daily_send'));

  remaining := public.resend_shared_budget_remaining();
  claim_limit := least(p_limit, remaining, 90);
  if claim_limit < 1 then
    return;
  end if;

  return query
  with picked as (
    select w.wave_id, w.application_id,
      (d.ambiguous_at is not null) as was_ambiguous
    from public.wave_emails w
    join public.applications a on a.id = w.application_id
    left join public.wave_email_dispatch d
      on d.wave_id = w.wave_id and d.application_id = w.application_id
    where w.wave_id = p_wave_id
      and w.sent_at is null
      and (w.claimed_at is null or w.claimed_at < now() - interval '2 minutes')
      and a.decision = w.decision
      and (
        p_include_ambiguous
        or d.wave_id is null
        or (
          d.ambiguous_at is null
          and d.first_attempt_at > now() - interval '20 hours'
        )
      )
    order by w.attempts, w.application_id
    limit claim_limit
    for update of w skip locked
  ), claimed as (
    update public.wave_emails w
    set claimed_at = now(), attempts = w.attempts + 1
    from picked p
    where w.wave_id = p.wave_id and w.application_id = p.application_id
    returning w.wave_id, w.application_id, w.decision, w.attempts, p.was_ambiguous
  )
  select c.application_id, c.decision, a.email, a.first_name, c.attempts, c.was_ambiguous
  from claimed c
  join public.applications a on a.id = c.application_id;
end;
$$;

-- Cron drain across every wave (oldest first). Never includes ambiguous / stale
-- idempotency-window rows — those need an admin Retry.
create or replace function public.claim_pending_wave_emails(p_limit int default 90)
returns table (
  wave_id bigint,
  application_id uuid,
  decision text,
  email text,
  first_name text,
  attempts int,
  ambiguous boolean
)
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  remaining int;
  claim_limit int;
begin
  if not public.resend_email_caller_allowed() then
    return;
  end if;

  if p_limit is null or p_limit < 1 then
    return;
  end if;

  perform pg_advisory_xact_lock(hashtext('public.resend_daily_send'));

  -- Rows whose first attempt is older than 20h and still unsent are unsafe to
  -- auto-retry (Resend idempotency may have expired). Mark them for the admin.
  update public.wave_email_dispatch d
  set ambiguous_at = coalesce(d.ambiguous_at, now())
  from public.wave_emails w
  where w.wave_id = d.wave_id
    and w.application_id = d.application_id
    and w.sent_at is null
    and d.ambiguous_at is null
    and d.first_attempt_at <= now() - interval '20 hours';

  remaining := public.resend_shared_budget_remaining();
  claim_limit := least(p_limit, remaining, 90);
  if claim_limit < 1 then
    return;
  end if;

  return query
  with picked as (
    select w.wave_id, w.application_id
    from public.wave_emails w
    join public.applications a on a.id = w.application_id
    left join public.wave_email_dispatch d
      on d.wave_id = w.wave_id and d.application_id = w.application_id
    where w.sent_at is null
      and (w.claimed_at is null or w.claimed_at < now() - interval '2 minutes')
      and a.decision = w.decision
      and (
        d.wave_id is null
        or (
          d.ambiguous_at is null
          and d.first_attempt_at > now() - interval '20 hours'
        )
      )
    order by w.wave_id asc, w.attempts asc, w.application_id asc
    limit claim_limit
    for update of w skip locked
  ), claimed as (
    update public.wave_emails w
    set claimed_at = now(), attempts = w.attempts + 1
    from picked p
    where w.wave_id = p.wave_id and w.application_id = p.application_id
    returning w.wave_id, w.application_id, w.decision, w.attempts
  )
  select c.wave_id, c.application_id, c.decision, a.email, a.first_name, c.attempts, false
  from claimed c
  join public.applications a on a.id = c.application_id;
end;
$$;

-- Hands a claimed row back without marking it failed. Refunds the attempt so a
-- daily_quota_exceeded 429 does not burn the counter. Deletes a non-ambiguous
-- dispatch row so never-sent claims are not later marked stuck/ambiguous.
create or replace function public.release_wave_email_claim(p_wave_id bigint, p_application_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.resend_email_caller_allowed() then
    raise exception 'Admins only';
  end if;

  update public.wave_emails
  set
    claimed_at = null,
    attempts = greatest(0, attempts - 1)
  where wave_id = p_wave_id
    and application_id = p_application_id
    and sent_at is null
    and claimed_at is not null;

  delete from public.wave_email_dispatch
  where wave_id = p_wave_id
    and application_id = p_application_id
    and ambiguous_at is null;
end;
$$;


-- Records that a send is about to be attempted (starts the idempotency clock).
-- Not written on claim alone, so deadline/quota releases never create dispatch rows.
create or replace function public.ensure_wave_email_dispatch(p_wave_id bigint, p_application_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.resend_email_caller_allowed() then
    raise exception 'Admins only';
  end if;

  insert into public.wave_email_dispatch (wave_id, application_id, first_attempt_at, ambiguous_at)
  values (p_wave_id, p_application_id, now(), null)
  on conflict (wave_id, application_id) do update
    set first_attempt_at = public.wave_email_dispatch.first_attempt_at;
end;
$$;

-- Send likely succeeded but sent_at was not saved (or the request timed out after
-- the provider accepted it). Cron must not auto-retry once the idempotency window
-- is gone; admins see these on the Decisions page.
create or replace function public.mark_wave_email_ambiguous(p_wave_id bigint, p_application_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.resend_email_caller_allowed() then
    raise exception 'Admins only';
  end if;

  insert into public.wave_email_dispatch (wave_id, application_id, first_attempt_at, ambiguous_at)
  values (p_wave_id, p_application_id, now(), now())
  on conflict (wave_id, application_id) do update
    set ambiguous_at = coalesce(public.wave_email_dispatch.ambiguous_at, now());

  update public.wave_emails
  set
    claimed_at = null,
    error = 'Send may have succeeded; confirm before retrying'
  where wave_id = p_wave_id
    and application_id = p_application_id
    and sent_at is null;
end;
$$;

-- Clears dispatch after a confirmed sent_at. Do not call on release/failure —
-- those must leave ambiguous_at in place so cron keeps skipping the row.
create or replace function public.clear_wave_email_dispatch(p_wave_id bigint, p_application_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.resend_email_caller_allowed() then
    raise exception 'Admins only';
  end if;

  delete from public.wave_email_dispatch
  where wave_id = p_wave_id and application_id = p_application_id;
end;
$$;

-- Draft-reminder claim under the same shared 90/UTC-day budget (counts wave emails
-- and draft reminders). App code should call this instead of claim_draft_reminder_queue.
create or replace function public.claim_draft_reminder_queue_shared(p_limit int default 90)
returns setof public.draft_reminder_queue
language plpgsql
security definer
set search_path = ''
as $$
declare
  remaining int;
  claim_limit int;
begin
  if not public.resend_email_caller_allowed() then
    raise exception 'Admins only';
  end if;

  if p_limit is null or p_limit < 1 then
    return;
  end if;

  perform pg_advisory_xact_lock(hashtext('public.resend_daily_send'));

  remaining := public.resend_shared_budget_remaining();
  claim_limit := least(p_limit, remaining, 90);
  if claim_limit < 1 then
    return;
  end if;

  return query
  with picked as (
    select q.id
    from public.draft_reminder_queue q
    where q.status = 'pending'
      and (q.claimed_at is null or q.claimed_at < now() - interval '10 minutes')
    order by q.created_at asc, q.id asc
    limit claim_limit
    for update skip locked
  )
  update public.draft_reminder_queue q
  set claimed_at = now()
  from picked
  where q.id = picked.id
  returning q.*;
end;
$$;

-- Same as start_draft_reminder_run, but the budget check uses the shared 90 cap
-- across wave emails and draft reminders.
create or replace function public.start_draft_reminder_run_shared()
returns table (
  ok boolean,
  code text,
  run_id uuid,
  queued int,
  last_at timestamptz,
  pending int,
  sent_today int
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  pending_count int;
  last_started timestamptz;
  last_sent timestamptz;
  anchor timestamptz;
  used int;
  draft_count int;
  new_run uuid;
begin
  if not public.resend_email_caller_allowed() then
    raise exception 'Admins only';
  end if;

  perform pg_advisory_xact_lock(hashtext('public.resend_daily_send'));

  select count(*)::int into pending_count
  from public.draft_reminder_queue
  where status = 'pending';
  if pending_count > 0 then
    return query select false, 'pending'::text, null::uuid, 0, null::timestamptz, pending_count, 0;
    return;
  end if;

  select started_at into last_started
  from public.draft_reminder_runs
  order by started_at desc
  limit 1;

  select sent_at into last_sent
  from public.draft_reminder_queue
  where status = 'sent' and sent_at is not null
  order by sent_at desc
  limit 1;

  anchor := greatest(last_started, last_sent);
  if anchor is not null and anchor + interval '24 hours' > now() then
    return query select false, 'cooldown'::text, null::uuid, 0, anchor, 0, 0;
    return;
  end if;

  used := 90 - public.resend_shared_budget_remaining();
  if public.resend_shared_budget_remaining() < 1 then
    return query select false, 'budget'::text, null::uuid, 0, null::timestamptz, 0, used;
    return;
  end if;

  select count(*)::int into draft_count
  from public.applications
  where status = 'draft';
  if draft_count < 1 then
    return query select false, 'empty'::text, null::uuid, 0, null::timestamptz, 0, used;
    return;
  end if;

  insert into public.draft_reminder_runs (recipients, sent_by)
  values (draft_count, auth.uid())
  returning id into new_run;

  insert into public.draft_reminder_queue (run_id, application_id)
  select new_run, applications.id
  from public.applications
  where applications.status = 'draft';

  return query select true, 'ok'::text, new_run, draft_count, null::timestamptz, 0, used;
end;
$$;

revoke all on function public.resend_email_caller_allowed() from public, anon, authenticated, service_role;
revoke all on function public.resend_shared_budget_remaining() from public, anon, authenticated, service_role;
revoke all on function public.claim_wave_emails_budgeted(bigint, int, boolean) from public, anon, authenticated;
revoke all on function public.claim_pending_wave_emails(int) from public, anon, authenticated;
revoke all on function public.release_wave_email_claim(bigint, uuid) from public, anon, authenticated;
revoke all on function public.ensure_wave_email_dispatch(bigint, uuid) from public, anon, authenticated;
revoke all on function public.mark_wave_email_ambiguous(bigint, uuid) from public, anon, authenticated;
revoke all on function public.clear_wave_email_dispatch(bigint, uuid) from public, anon, authenticated;
revoke all on function public.claim_draft_reminder_queue_shared(int) from public, anon, authenticated;
revoke all on function public.start_draft_reminder_run_shared() from public, anon, authenticated;

-- Budget remaining is only for other security-definer helpers (same owner); not
-- callable by clients. Admin/service paths use the claim/start RPCs below.
grant execute on function public.claim_wave_emails_budgeted(bigint, int, boolean) to authenticated, service_role;
grant execute on function public.claim_pending_wave_emails(int) to authenticated, service_role;
grant execute on function public.release_wave_email_claim(bigint, uuid) to authenticated, service_role;
grant execute on function public.ensure_wave_email_dispatch(bigint, uuid) to authenticated, service_role;
grant execute on function public.mark_wave_email_ambiguous(bigint, uuid) to authenticated, service_role;
grant execute on function public.clear_wave_email_dispatch(bigint, uuid) to authenticated, service_role;
grant execute on function public.claim_draft_reminder_queue_shared(int) to authenticated, service_role;
grant execute on function public.start_draft_reminder_run_shared() to authenticated, service_role;

commit;
