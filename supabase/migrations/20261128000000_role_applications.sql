-- Mentor and volunteer applications. Kept apart from public.applications so a
-- person can hold a hacker application and a mentor and a volunteer one, but
-- only one of each role. No drafts: rows exist only once submitted.
create table if not exists public.role_applications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  email text not null check (length(email) <= 320),
  role text not null check (role in ('mentor', 'volunteer')),
  submission_id text not null unique check (length(submission_id) <= 100),
  submitted_at timestamptz not null default now(),
  created_at timestamptz not null default now(),

  first_name text not null check (length(first_name) <= 100),
  last_name text not null check (length(last_name) <= 100),
  preferred_name text check (length(preferred_name) <= 100),
  phone text not null check (length(phone) <= 30),
  pronouns text check (length(pronouns) <= 50),

  -- Only current Ontario Tech students sign as internal on the indemnification form.
  otu_student boolean not null,
  organization text check (length(organization) <= 200),
  job_title text check (length(job_title) <= 200),
  program text check (length(program) <= 200),
  year_of_study text check (length(year_of_study) <= 50),

  expertise text[] check (cardinality(expertise) <= 20),
  tasks text[] check (cardinality(tasks) <= 20),
  availability text[] not null check (cardinality(availability) between 1 and 20),
  linkedin_url text check (length(linkedin_url) <= 500),
  github_url text check (length(github_url) <= 500),
  note text check (length(note) <= 1000),
  prior_experience boolean,

  tshirt_size text not null check (length(tshirt_size) <= 20),
  dietary text check (length(dietary) <= 500),
  accessibility text check (length(accessibility) <= 1000),
  emergency_name text check (length(emergency_name) <= 200),
  emergency_phone text check (length(emergency_phone) <= 30),

  consent_coc boolean not null,
  consent_privacy boolean not null,
  consent_indemnification boolean not null,
  consent_esignature boolean not null,
  consent_mlh_coc boolean not null,
  consent_mlh_share boolean not null,
  consent_mlh_emails boolean,
  indemnification_path text not null check (length(indemnification_path) <= 500),

  decision text check (decision in ('accepted', 'waitlisted', 'rejected')),

  constraint role_applications_email_lowercase check (email = lower(email)),
  constraint role_applications_one_per_role unique (user_id, role)
);

create index if not exists role_applications_role_idx on public.role_applications (role);

alter table public.role_applications enable row level security;

drop policy if exists "role_applications_select_own" on public.role_applications;
create policy "role_applications_select_own"
  on public.role_applications for select to authenticated
  using (user_id = (select auth.uid()));

-- Same two admin checks public.applications is readable by.
drop policy if exists "reg_admins_select_all_role_applications" on public.role_applications;
create policy "reg_admins_select_all_role_applications"
  on public.role_applications for select to authenticated
  using ((select public.reg_is_admin()));

drop policy if exists "admin_users_select_all_role_applications" on public.role_applications;
create policy "admin_users_select_all_role_applications"
  on public.role_applications for select to authenticated
  using ((select public.is_admin()));

-- No insert/update/delete policies: the submit action writes with the service
-- role after its own checks. Revoke too, so a future policy can't open it by accident.
revoke insert, update, delete on public.role_applications from anon, authenticated;
