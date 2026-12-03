-- Mentors attach a resume (required); volunteers can (optional). The file sits
-- in the resumes bucket under the applicant's own folder, named
-- <role>-resume-<uuid>.pdf so it never collides with their hacker resume.
alter table public.role_applications
  add column if not exists resume_path text check (length(resume_path) <= 500);

-- not valid: mentors who applied before this existed keep their rows; every
-- new or changed row must follow it.
alter table public.role_applications
  drop constraint if exists role_applications_mentor_resume;
alter table public.role_applications
  add constraint role_applications_mentor_resume check (role <> 'mentor' or resume_path is not null) not valid;
