-- Daily budget for decision-wave emails under Resend's free plan (100/UTC day).
-- Uses existing wave_emails rows (sent_at null = still owed) as the only recipient
-- queue — no parallel recipient table. Cap is 90/UTC day so ~10 stay free for
-- confirmation and other transactional mail. Does not alter wave_emails columns.
--
-- Safe to run more than once, in a single transaction.

begin;

-- Speeds up "sent since midnight UTC" counts used by the claim budget.
create index if not exists wave_emails_sent_at_idx
  on public.wave_emails (sent_at)
  where sent_at is not null;

-- Oldest unsent first across waves (cron drains every wave under the shared budget).
create index if not exists wave_emails_unsent_attempts_idx
  on public.wave_emails (attempts, wave_id, application_id)
  where sent_at is null;

create or replace function public.wave_email_caller_allowed()
returns boolean
language sql
stable
set search_path = ''
as $$
  select coalesce((select public.is_admin()), false)
    or coalesce(current_setting('request.jwt.claim.role', true), '') = 'service_role';
$$;

-- Atomically claim up to p_limit unsent emails for one wave, reserving the
-- remaining UTC-day budget (90 minus sent today minus in-flight claims). Stale
-- claims after 2 minutes are reclaimable. Never emails a decision they no longer have.
create or replace function public.claim_wave_emails(p_wave_id bigint, p_limit int)
returns table (application_id uuid, decision text, email text, first_name text)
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
  if not public.wave_email_caller_allowed() then
    return;
  end if;

  if p_wave_id is null or p_limit is null or p_limit < 1 then
    return;
  end if;

  perform pg_advisory_xact_lock(hashtext('public.wave_email_send'));

  select count(*)::int into sent_count
  from public.wave_emails
  where sent_at is not null
    and sent_at >= (date_trunc('day', now() at time zone 'utc') at time zone 'utc');

  select count(*)::int into inflight
  from public.wave_emails
  where sent_at is null
    and claimed_at is not null
    and claimed_at >= now() - interval '2 minutes';

  remaining := greatest(0, 90 - sent_count - inflight);
  claim_limit := least(p_limit, remaining, 90);
  if claim_limit < 1 then
    return;
  end if;

  return query
  with picked as (
    select w.wave_id, w.application_id
    from public.wave_emails w
    join public.applications a on a.id = w.application_id
    where w.wave_id = p_wave_id
      and w.sent_at is null
      and (w.claimed_at is null or w.claimed_at < now() - interval '2 minutes')
      and a.decision = w.decision
    order by w.attempts, w.application_id
    limit claim_limit
    for update of w skip locked
  ), claimed as (
    update public.wave_emails w
    set claimed_at = now(), attempts = w.attempts + 1
    from picked p
    where w.wave_id = p.wave_id and w.application_id = p.application_id
    returning w.application_id, w.decision
  )
  select c.application_id, c.decision, a.email, a.first_name
  from claimed c
  join public.applications a on a.id = c.application_id;
end;
$$;

-- Same budget rules, but across every wave (oldest wave first). Used by the
-- daily cron after midnight UTC so a released wave finishes without more clicks.
create or replace function public.claim_pending_wave_emails(p_limit int default 90)
returns table (
  wave_id bigint,
  application_id uuid,
  decision text,
  email text,
  first_name text
)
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
  if not public.wave_email_caller_allowed() then
    return;
  end if;

  if p_limit is null or p_limit < 1 then
    return;
  end if;

  perform pg_advisory_xact_lock(hashtext('public.wave_email_send'));

  select count(*)::int into sent_count
  from public.wave_emails
  where sent_at is not null
    and sent_at >= (date_trunc('day', now() at time zone 'utc') at time zone 'utc');

  select count(*)::int into inflight
  from public.wave_emails
  where sent_at is null
    and claimed_at is not null
    and claimed_at >= now() - interval '2 minutes';

  remaining := greatest(0, 90 - sent_count - inflight);
  claim_limit := least(p_limit, remaining, 90);
  if claim_limit < 1 then
    return;
  end if;

  return query
  with picked as (
    select w.wave_id, w.application_id
    from public.wave_emails w
    join public.applications a on a.id = w.application_id
    where w.sent_at is null
      and (w.claimed_at is null or w.claimed_at < now() - interval '2 minutes')
      and a.decision = w.decision
    order by w.wave_id asc, w.attempts asc, w.application_id asc
    limit claim_limit
    for update of w skip locked
  ), claimed as (
    update public.wave_emails w
    set claimed_at = now(), attempts = w.attempts + 1
    from picked p
    where w.wave_id = p.wave_id and w.application_id = p.application_id
    returning w.wave_id, w.application_id, w.decision
  )
  select c.wave_id, c.application_id, c.decision, a.email, a.first_name
  from claimed c
  join public.applications a on a.id = c.application_id;
end;
$$;

-- Hands a claimed row back to the queue without marking it failed. Refunds the
-- attempt so a daily_quota_exceeded 429 does not burn the counter.
create or replace function public.release_wave_email_claim(p_wave_id bigint, p_application_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.wave_email_caller_allowed() then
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
end;
$$;

revoke all on function public.wave_email_caller_allowed() from public, anon, authenticated;
revoke all on function public.claim_wave_emails(bigint, int) from public, anon;
revoke all on function public.claim_pending_wave_emails(int) from public, anon, authenticated;
revoke all on function public.release_wave_email_claim(bigint, uuid) from public, anon, authenticated;

grant execute on function public.claim_wave_emails(bigint, int) to authenticated, service_role;
grant execute on function public.claim_pending_wave_emails(int) to authenticated, service_role;
grant execute on function public.release_wave_email_claim(bigint, uuid) to authenticated, service_role;

commit;
