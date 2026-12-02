-- Accepted applicants' indemnification PDFs are also copied into a Google Drive
-- folder per role (src/lib/indemnification/drive-mirror.ts): on wave release for
-- hackers, on accept for judges, mentors and volunteers. Supabase storage stays
-- the source of truth; these only remember which Drive file holds the copy, so
-- an un-accept or delete can trash it and a repeat accept updates it instead of
-- adding a duplicate. The server (service role) clears them when it trashes one.
alter table public.applications
  add column if not exists drive_file_id text check (length(drive_file_id) <= 200),
  add column if not exists drive_synced_at timestamptz;

alter table public.role_applications
  add column if not exists drive_file_id text check (length(drive_file_id) <= 200),
  add column if not exists drive_synced_at timestamptz;

-- Accepted applicants whose copy isn't in Drive (yet, or after a failed upload).
create index if not exists applications_drive_unsynced_idx
  on public.applications (id) where decision = 'accepted' and drive_file_id is null;
create index if not exists role_applications_drive_unsynced_idx
  on public.role_applications (id) where decision = 'accepted' and drive_file_id is null;

-- Hackers can update their own draft row, and the next accept overwrites (and an
-- un-accept trashes) whichever Drive file drive_file_id points at. So only the
-- service role (no auth.uid()) may set or clear these: otherwise a hacker could
-- point it at someone else's file. role_applications needs nothing: its insert/update are revoked.
create or replace function public.protect_application_drive_sync()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if auth.uid() is not null and (
    new.drive_file_id is distinct from (case when tg_op = 'UPDATE' then old.drive_file_id end)
    or new.drive_synced_at is distinct from (case when tg_op = 'UPDATE' then old.drive_synced_at end)
  ) then
    raise exception 'Only the server can set the Drive copy';
  end if;
  return new;
end;
$$;

drop trigger if exists applications_protect_drive_sync on public.applications;
create trigger applications_protect_drive_sync
  before insert or update on public.applications
  for each row execute function public.protect_application_drive_sync();
