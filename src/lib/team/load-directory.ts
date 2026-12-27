import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { requireTeamAccess } from './access';
import { missingListingFields, teammateListingIssue } from './listing';
import { teamProfile, safeSlackProfileUrl, type TeamProfileRow, type TeamDirectoryData, type Bookmark, type RecruitingTeam, type TeamMember } from './profiles';

const LEGACY_COLUMNS = 'id,full_name,school,avatar_url,github_url,linkedin_url,instagram_url,slack_url';
export const PROFILE_COLUMNS = `${LEGACY_COLUMNS},team_bio,team_skills,team_roles,team_seeking,team_interests,team_goal,team_experience,team_found,team_confirmed_at`;
const PAGE_SIZE = 500;
type PageResult = { data: unknown[] | null; count: number | null; error: unknown };
type DirectoryRow = TeamProfileRow & { total_count?: number | string | null };
async function allPages<T>(query: (offset: number) => PromiseLike<PageResult>): Promise<T[] | null> {
  const rows: T[] = [];
  for (let offset = 0; ;) {
    const { data, count, error } = await query(offset);
    if (error || !data || count === null) return null;
    rows.push(...data as T[]);
    offset += data.length;
    if (offset >= count) return rows;
    if (!data.length) return null;
  }
}
async function loadDirectoryPages(
  session: SupabaseClient,
  columns: string,
  userId: string,
): Promise<TeamProfileRow[] | null> {
  const first = await session.rpc('teammate_directory', { p_offset: 0, p_limit: PAGE_SIZE });
  if ((first.error as { code?: string } | null)?.code === 'PGRST202') {
    // Privacy RPC not applied yet; keep the pre-migration directory query.
    return allPages<TeamProfileRow>(offset => session.from('profiles').select(columns, { count: 'exact' })
      .eq('looking_for_team', true).neq('id', userId).order('id').range(offset, offset + PAGE_SIZE - 1));
  }
  if (first.error) return null;
  return allPages<TeamProfileRow>(async offset => {
    const { data, error } = offset === 0
      ? first
      : await session.rpc('teammate_directory', { p_offset: offset, p_limit: PAGE_SIZE });
    if (error) return { data: null, count: null, error };
    const rows = (data ?? []) as DirectoryRow[];
    if (!rows.length) return { data: [], count: offset === 0 ? 0 : offset, error: null };
    return { data: rows, count: Number(rows[0].total_count ?? 0), error: null };
  });
}
export async function loadTeamDirectory(existing?: { session: SupabaseClient; user: { id: string } }): Promise<({ ok: true } & TeamDirectoryData) | { ok: false }> {
  const access = existing ? { ok: true as const, session: existing.session, user: existing.user } : await requireTeamAccess();
  if (!access.ok) return { ok: false };
  const { session, user } = access;
  let columns = PROFILE_COLUMNS;
  let ownResult = await session.from('profiles').select(`${columns},looking_for_team`).eq('id', user.id).maybeSingle();
  let upgraded = true;
  if (ownResult.error?.code === '42703' || ownResult.error?.code === 'PGRST204') {
    // The existing directory remains usable until the additive migration is applied.
    columns = LEGACY_COLUMNS; upgraded = false;
    ownResult = await session.from('profiles').select(`${columns},looking_for_team`).eq('id', user.id).maybeSingle();
  }
  if (ownResult.error || !ownResult.data) return { ok: false };
  const own = ownResult.data as unknown as TeamProfileRow;
  // Other hackers' cards come from teammate_directory(), never a direct profiles select.
  const profiles = await loadDirectoryPages(session, columns, user.id);
  if (!profiles) return { ok: false };
  let bookmarks: Bookmark[] = [], teams: RecruitingTeam[] = [], members: TeamMember[] = [];
  let recruitingReady = upgraded;
  if (upgraded) {
    const results = await Promise.all([
      allPages<Bookmark>(offset => session.from('teammate_bookmarks').select('id,target_id,saved', { count: 'exact' }).eq('owner_id', user.id).order('id').range(offset, offset + PAGE_SIZE - 1)),
      allPages<RecruitingTeam>(async offset => {
        const base = 'id,owner_id,name,pitch,roles_needed,interests,goal,capacity,status,created_at';
        const query = (columns: string) => session.from('recruiting_teams').select(columns, { count: 'exact' }).order('id').range(offset, offset + PAGE_SIZE - 1);
        const attempts = recruitingReady
          ? [`${base},slack_url,spots_needed`, `${base},slack_url`, `${base},spots_needed`, base]
          : [`${base},spots_needed`, base];
        let used = attempts[0];
        let result = await query(used);
        for (const columns of attempts.slice(1)) {
          if (!['42703', 'PGRST204'].includes((result.error as { code?: string } | null)?.code ?? '')) break;
          used = columns;
          result = await query(columns);
        }
        if (!used.includes('slack_url')) recruitingReady = false;
        return result;
      }),
      allPages<TeamMember>(offset => session.from('team_memberships').select('id,team_id,user_id,display_name', { count: 'exact' }).eq('user_id', user.id).order('id').range(offset, offset + PAGE_SIZE - 1)),
    ]);
    if (results.some(result => result === null)) return { ok: false };
    bookmarks = results[0]!; teams = results[1]!.map(team => ({ ...team, slack_url: safeSlackProfileUrl(team.slack_url ?? null) })); members = results[2]!;
  }
  const missing = missingListingFields(own);
  // Apply the publishing rule here too, so old opt-ins and direct API writes
  // cannot put empty cards into the client directory or its counts.
  return { ok: true, own: teamProfile(own), missing, listed: own.looking_for_team === true && !missing.length, found: own.team_found === true,
    upgraded, profiles: profiles.filter(profile => !teammateListingIssue(profile)).map(teamProfile), bookmarks, teams, members, recruitingReady };
}
