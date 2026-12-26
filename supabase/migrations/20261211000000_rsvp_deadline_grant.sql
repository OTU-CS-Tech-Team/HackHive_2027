-- Let every role that can fire the applications RSVP trigger call its
-- deadline helper (on top of 20261210000000_rsvp_end_of_day.sql).
--
-- sync_application_rsvp() runs as whoever updates the row, and only calls
-- rsvp_deadline_after() when someone moves onto accepted. Today that's
-- release_wave() (security definer) or the service role, but an admin or a
-- read-only check calling it directly got "permission denied". It's a pure
-- date calculation, so there's nothing to protect.
--
-- Safe to run more than once, in a single transaction.

begin;

grant execute on function public.rsvp_deadline_after(timestamptz) to authenticated, service_role;

commit;
