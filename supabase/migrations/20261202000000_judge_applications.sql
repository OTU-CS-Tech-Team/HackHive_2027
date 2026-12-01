-- Judges apply through the same form and table as mentors and volunteers.
-- Dashboard access needs nothing new: is_accepted_helper() counts an accepted
-- row of any role, and the teammate finder stays hacker-only.

-- The role check was written inline, so Postgres named it role_applications_role_check.
alter table public.role_applications
  drop constraint if exists role_applications_role_check;
alter table public.role_applications
  add constraint role_applications_role_check check (role in ('mentor', 'volunteer', 'judge'));

-- "Have you judged a hackathon before?" Judges answer it; everyone else leaves it null.
alter table public.role_applications
  add column if not exists judged_before boolean;

-- Judges attach a resume too (required), like mentors. not valid for the same
-- reason as the rule it replaces: rows already in keep theirs, every new or
-- changed row must follow it.
alter table public.role_applications
  drop constraint if exists role_applications_mentor_resume;
alter table public.role_applications
  drop constraint if exists role_applications_resume_required;
alter table public.role_applications
  add constraint role_applications_resume_required
  check (role not in ('mentor', 'judge') or resume_path is not null) not valid;
