-- Event-day attendance: admins tick off confirmed hackers as they arrive, from
-- /admin/attendance (pass scan, search or checkbox). One row = checked in;
-- deleting the row undoes it. A separate table, not a column on applications,
-- because hackers can write parts of their own application row.

create table if not exists public.attendance (
  application_id uuid primary key references public.applications on delete cascade,
  checked_in_at timestamptz not null default now(),
  checked_in_by uuid references public.profiles on delete set null default auth.uid()
);

alter table public.attendance enable row level security;

drop policy if exists "attendance_admin_all" on public.attendance;
create policy "attendance_admin_all" on public.attendance
  for all to authenticated
  using ((select public.is_admin()))
  -- Only accepted hackers who confirmed their RSVP can be checked in (same rule as
  -- is_accepted()). Undoing still works if their decision or RSVP changes later.
  with check (
    (select public.is_admin())
    and exists (
      select 1 from public.applications
      where applications.id = attendance.application_id
        and applications.decision = 'accepted' and applications.rsvp = 'confirmed'
    )
  );

revoke all on public.attendance from anon;
grant select, insert, delete on public.attendance to authenticated;

-- Live sync between check-in desks. Realtime applies the RLS above, so only
-- admins get the inserts. Guarded so the file can run more than once.
do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'attendance') then
    alter publication supabase_realtime add table public.attendance;
  end if;
end $$;
