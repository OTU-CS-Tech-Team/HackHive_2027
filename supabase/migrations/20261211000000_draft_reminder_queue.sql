-- Per-applicant queue for draft reminder runs, so a run can send up to 75 emails
-- per UTC day and leave the rest pending for the daily cron (Resend free plan is
-- 100/day). Does not alter draft_reminder_runs or applications.
--
-- Safe to run more than once, in a single transaction.

begin;

create table if not exists public.draft_reminder_queue (
  id uuid primary key default gen_random_uuid(),
  run_id uuid not null references public.draft_reminder_runs (id) on delete cascade,
  application_id uuid not null references public.applications (id) on delete cascade,
  status text not null default 'pending'
    check (status in ('pending', 'sent', 'skipped', 'failed')),
  sent_at timestamptz,
  error text,
  -- Set while a worker is sending; stale claims (>10 min) can be reclaimed.
  claimed_at timestamptz,
  created_at timestamptz not null default now(),
  unique (run_id, application_id)
);

-- Cron / admin claim the oldest unclaimed pending rows first.
create index if not exists draft_reminder_queue_pending_created_at_idx
  on public.draft_reminder_queue (created_at)
  where status = 'pending';

create index if not exists draft_reminder_queue_run_id_idx
  on public.draft_reminder_queue (run_id);

create index if not exists draft_reminder_queue_sent_at_idx
  on public.draft_reminder_queue (sent_at)
  where status = 'sent';

alter table public.draft_reminder_queue enable row level security;

-- Admins only, matching draft_reminder_runs.
drop policy if exists "draft_reminder_queue_admin_read" on public.draft_reminder_queue;
create policy "draft_reminder_queue_admin_read" on public.draft_reminder_queue
  for select to authenticated using ((select public.is_admin()));

drop policy if exists "draft_reminder_queue_admin_insert" on public.draft_reminder_queue;
create policy "draft_reminder_queue_admin_insert" on public.draft_reminder_queue
  for insert to authenticated
  with check ((select public.is_admin()));

drop policy if exists "draft_reminder_queue_admin_update" on public.draft_reminder_queue;
create policy "draft_reminder_queue_admin_update" on public.draft_reminder_queue
  for update to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

revoke all on table public.draft_reminder_queue from public, anon;
grant select, insert, update on public.draft_reminder_queue to authenticated;
grant select, insert, update on public.draft_reminder_queue to service_role;

-- Keep run totals in step with queue status changes using SQL increments, so
-- concurrent workers can't overwrite each other's sent/failed/skipped counts.
create or replace function public.draft_reminder_queue_bump_run()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and old.status = 'pending' and new.status is distinct from old.status then
    update public.draft_reminder_runs
    set
      sent = sent + case when new.status = 'sent' then 1 else 0 end,
      skipped = skipped + case when new.status = 'skipped' then 1 else 0 end,
      failed = failed + case when new.status = 'failed' then 1 else 0 end
    where id = new.run_id;
  end if;
  return new;
end;
$$;

drop trigger if exists draft_reminder_queue_bump_run on public.draft_reminder_queue;
create trigger draft_reminder_queue_bump_run
  after update of status on public.draft_reminder_queue
  for each row execute function public.draft_reminder_queue_bump_run();

create or replace function public.draft_reminder_caller_allowed()
returns boolean
language sql
stable
set search_path = ''
as $$
  select coalesce((select public.is_admin()), false)
    or coalesce(current_setting('request.jwt.claim.role', true), '') = 'service_role';
$$;

-- Atomically start a reminder run: lock, enforce pending/cooldown/budget, then
-- insert the run and snapshot current drafts in one transaction. A queue insert
-- failure rolls the run back, so an orphan run can't start a 24h cooldown.
create or replace function public.start_draft_reminder_run()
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
  sent_count int;
  draft_count int;
  new_run uuid;
begin
  if not public.draft_reminder_caller_allowed() then
    raise exception 'Admins only';
  end if;

  perform pg_advisory_xact_lock(hashtext('public.draft_reminder_send'));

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

  select count(*)::int into sent_count
  from public.draft_reminder_queue
  where status = 'sent'
    and sent_at >= (date_trunc('day', now() at time zone 'utc') at time zone 'utc');
  if sent_count >= 75 then
    return query select false, 'budget'::text, null::uuid, 0, null::timestamptz, 0, sent_count;
    return;
  end if;

  select count(*)::int into draft_count
  from public.applications
  where status = 'draft';
  if draft_count < 1 then
    return query select false, 'empty'::text, null::uuid, 0, null::timestamptz, 0, sent_count;
    return;
  end if;

  insert into public.draft_reminder_runs (recipients, sent_by)
  values (draft_count, auth.uid())
  returning id into new_run;

  insert into public.draft_reminder_queue (run_id, application_id)
  select new_run, applications.id
  from public.applications
  where applications.status = 'draft';

  return query select true, 'ok'::text, new_run, draft_count, null::timestamptz, 0, sent_count;
end;
$$;

-- Atomically claim up to p_limit pending rows, reserving the remaining UTC-day
-- budget (75 minus sent today minus in-flight claims). Stale claims after 10
-- minutes are reclaimable.
create or replace function public.claim_draft_reminder_queue(p_limit int default 75)
returns setof public.draft_reminder_queue
language plpgsql
security definer
set search_path = ''
as $$
declare
  sent_count int;
  inflight int;
  remaining int;
  claim_limit int;
begin
  if not public.draft_reminder_caller_allowed() then
    raise exception 'Admins only';
  end if;

  if p_limit is null or p_limit < 1 then
    return;
  end if;

  perform pg_advisory_xact_lock(hashtext('public.draft_reminder_send'));

  select count(*)::int into sent_count
  from public.draft_reminder_queue
  where status = 'sent'
    and sent_at >= (date_trunc('day', now() at time zone 'utc') at time zone 'utc');

  select count(*)::int into inflight
  from public.draft_reminder_queue
  where status = 'pending'
    and claimed_at is not null
    and claimed_at >= now() - interval '10 minutes';

  remaining := greatest(0, 75 - sent_count - inflight);
  claim_limit := least(p_limit, remaining, 75);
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

revoke all on function public.draft_reminder_queue_bump_run() from public, anon, authenticated;
revoke all on function public.draft_reminder_caller_allowed() from public, anon, authenticated;
revoke all on function public.start_draft_reminder_run() from public, anon, authenticated;
revoke all on function public.claim_draft_reminder_queue(int) from public, anon, authenticated;
grant execute on function public.start_draft_reminder_run() to authenticated, service_role;
grant execute on function public.claim_draft_reminder_queue(int) to authenticated, service_role;

commit;
