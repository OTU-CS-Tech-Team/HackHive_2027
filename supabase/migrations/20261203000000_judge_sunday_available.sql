-- Judges are only needed on Sunday, January 31, so they answer one yes/no
-- question instead of picking availability blocks. "No" is allowed: admins
-- see a flag next to their name and decide.
alter table public.role_applications
  add column if not exists sunday_available boolean;

-- availability is now for mentors and volunteers only. The inline
-- 1-to-20 check stays; a null passes it. Dropped before the update below,
-- which clears it on judge rows.
alter table public.role_applications
  alter column availability drop not null;

-- Judges who applied before this could only answer "Yes", saved as the
-- 'sun_judging' block. Move them onto the new column.
update public.role_applications
  set sunday_available = true, availability = null
  where role = 'judge' and sunday_available is null;

alter table public.role_applications
  drop constraint if exists role_applications_availability_by_role;
alter table public.role_applications
  add constraint role_applications_availability_by_role check (
    case when role = 'judge' then sunday_available is not null and availability is null
    else availability is not null and sunday_available is null end
  );
