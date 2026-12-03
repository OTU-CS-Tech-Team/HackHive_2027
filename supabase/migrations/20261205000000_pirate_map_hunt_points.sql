-- Award the pirate-map hunt once per user through a privileged, authenticated RPC.
create unique index point_transactions_once_per_pirate_hunt
  on public.point_transactions (user_id)
  where reason = 'Pirate map hunt';

create or replace function public.award_hunt_points()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_awarded int;
begin
  if v_user_id is null then
    raise exception 'Sign in to claim hunt points' using errcode = '42501';
  end if;

  if not public.is_admin() and now() < timestamptz '2027-01-29 05:00:00+00' then
    raise exception 'The hunt has not opened yet' using errcode = '42501';
  end if;

  insert into public.point_transactions (user_id, amount, reason)
  values (v_user_id, 100, 'Pirate map hunt')
  on conflict (user_id) where reason = 'Pirate map hunt' do nothing
  returning amount into v_awarded;

  return coalesce(v_awarded, 0);
end;
$$;

revoke all on function public.award_hunt_points() from public, anon;
grant execute on function public.award_hunt_points() to authenticated;
