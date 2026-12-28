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

-- Atomically claim up to p_limit pending rows (stale claims after 10 minutes are
-- reclaimable). Callers send, then mark each row sent/skipped/failed. Also pass a
-- Resend Idempotency-Key of draft-reminder/<queue.id> so a crash-retry can't
-- double-send even if the claim is reclaimed.
--
-- security definer so the service role can claim without an RLS policy, but the
-- body still refuses anyone who is not an admin or the service role. Execute is
-- revoked from public and anon (Supabase grants new functions to anon by default).
create or replace function public.claim_draft_reminder_queue(p_limit int default 75)
returns setof public.draft_reminder_queue
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- is_admin() covers authenticated admins. The service role is identified the same
  -- way PostgREST does (JWT role claim); current_user inside SECURITY DEFINER is the
  -- function owner, so it can't be used to detect the caller.
  if not (
    coalesce((select public.is_admin()), false)
    or coalesce(current_setting('request.jwt.claim.role', true), '') = 'service_role'
  ) then
    raise exception 'Admins only';
  end if;

  if p_limit is null or p_limit < 1 then
    return;
  end if;

  return query
  with picked as (
    select q.id
    from public.draft_reminder_queue q
    where q.status = 'pending'
      and (q.claimed_at is null or q.claimed_at < now() - interval '10 minutes')
    order by q.created_at asc, q.id asc
    limit least(p_limit, 75)
    for update skip locked
  )
  update public.draft_reminder_queue q
  set claimed_at = now()
  from picked
  where q.id = picked.id
  returning q.*;
end;
$$;

revoke all on function public.claim_draft_reminder_queue(int) from public, anon, authenticated;
grant execute on function public.claim_draft_reminder_queue(int) to authenticated, service_role;

commit;
