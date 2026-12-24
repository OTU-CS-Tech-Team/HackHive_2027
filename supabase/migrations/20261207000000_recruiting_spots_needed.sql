-- How many more teammates a recruiting post still needs (1–3).
-- Nullable so existing posts stay valid; owners set it when creating or editing.
alter table public.recruiting_teams
  add column spots_needed smallint
  check (spots_needed is null or spots_needed between 1 and 3);
