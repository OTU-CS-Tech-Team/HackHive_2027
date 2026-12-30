import { describe, it, expect, vi } from 'vitest';
vi.mock('server-only', () => ({}));
vi.mock('@/lib/team/access', () => ({ requireTeamAccess: vi.fn() }));
import { requireTeamAccess } from '@/lib/team/access';
import { loadTeamDirectory } from '@/lib/team/load-directory';

type PosterRow = {
  id: string; full_name: string; avatar_url: string | null;
  linkedin_url: string | null; github_url: string | null; instagram_url: string | null;
};

function row(index: number) {
  return { id: `person-${index}`, full_name: `Hacker ${index}`, school: 'Ontario Tech',
    avatar_url: null as string | null, github_url: null as string | null, linkedin_url: 'https://linkedin.com/in/hacker' as string | null, instagram_url: null as string | null,
    team_bio: 'Building an accessible campus map', team_skills: ['Figma'], team_roles: [] as string[], team_goal: 'learn' as const,
    email: `private-${index}@example.test`, looking_for_team: true };
}
function setup(legacy: boolean, incomplete = false, posters: PosterRow[] | 'missing' = []) {
  const selections: string[] = [], ranges: number[][] = [], tables: string[] = [], rpcCalls: { name: string; args: Record<string, unknown> }[] = [];
  const profiles = Array.from({ length: 1013 }, (_, index) => row(index));
  if (incomplete) {
    profiles[0].team_bio = '   ';
    profiles[500].team_skills = [];
    profiles[1012] = { ...profiles[1012], linkedin_url: null };
  }
  const legacyRow = (index: number) => ({ ...row(index), team_bio: undefined, team_skills: undefined, team_roles: undefined, team_goal: undefined });
  const session = {
    from: vi.fn((table: string) => {
      tables.push(table); let columns = '';
      const query = {
        select: vi.fn((value: string) => { selections.push(value); columns = value; return query; }),
        eq: vi.fn(() => query), neq: vi.fn(() => query), order: vi.fn(() => query),
        maybeSingle: vi.fn(async () => legacy && columns.includes('team_bio') ? { data: null, error: { code: '42703' } } : { data: legacy ? legacyRow(-1) : row(-1), error: null }),
        range: vi.fn(async (start: number, end: number) => {
          if (table === 'profiles') { ranges.push([start, end]); return { data: legacy ? profiles.slice(start, end + 1).map((_, index) => legacyRow(start + index)) : profiles.slice(start, end + 1), count: profiles.length, error: null }; }
          return { data: [], count: 0, error: null };
        }),
      };
      return query;
    }),
    rpc: vi.fn(async (name: string, args: Record<string, unknown> = {}) => {
      rpcCalls.push({ name, args });
      if (name === 'team_post_posters') {
        if (legacy || posters === 'missing') return { data: null, error: { code: 'PGRST202' } };
        return { data: posters, error: null };
      }
      if (name !== 'teammate_directory') return { data: null, error: { code: 'PGRST202' } };
      if (legacy) return { data: null, error: { code: 'PGRST202' } };
      const offset = Number(args.p_offset ?? 0);
      const limit = Number(args.p_limit ?? 500);
      const page = profiles.slice(offset, offset + limit).map(profile => {
        const { email, looking_for_team, ...safe } = profile;
        void email; void looking_for_team;
        return { ...safe, total_count: profiles.length };
      });
      ranges.push([offset, offset + limit - 1]);
      return { data: page, error: null };
    }),
  };
  vi.mocked(requireTeamAccess).mockResolvedValue({ ok: true, session, user: { id: 'self' } } as unknown as Awaited<ReturnType<typeof requireTeamAccess>>);
  return { selections, ranges, tables, rpcCalls, session };
}
describe('teammate data loading', () => {
  it('loads all 1,013 authorized profiles via teammate_directory without selecting or serializing emails', async () => {
    const { selections, ranges, tables, rpcCalls } = setup(false);
    const result = await loadTeamDirectory();
    expect(result.ok).toBe(true); if (!result.ok) throw new Error('Unexpected failure');
    expect(result.profiles).toHaveLength(1013);
    expect(ranges).toEqual([[0, 499], [500, 999], [1000, 1499]]);
    expect(rpcCalls.filter(call => call.name === 'teammate_directory')).toHaveLength(3);
    expect(rpcCalls.some(call => call.name === 'team_post_posters')).toBe(true);
    expect(rpcCalls.filter(call => call.name === 'teammate_directory').every(call => call.args.p_limit === 500)).toBe(true);
    expect(selections.every(columns => !columns.split(',').includes('email'))).toBe(true);
    expect(JSON.stringify(result)).not.toContain('@example.test');
    expect(result.upgraded).toBe(true);
    expect(result.recruitingReady).toBe(true);
    expect(result.posters).toEqual([]);
    expect(tables).not.toContain('team_join_requests');
    expect(result).not.toHaveProperty('requests');
  });
  it('keeps the existing directory functional before the new migration is applied', async () => {
    const { tables, rpcCalls } = setup(true);
    const result = await loadTeamDirectory();
    expect(result.ok).toBe(true); if (!result.ok) throw new Error('Unexpected failure');
    expect(result.upgraded).toBe(false); expect(result.profiles).toHaveLength(0);
    expect(result.listed).toBe(false);
    expect(result.posters).toEqual([]);
    expect(tables.every(table => table === 'profiles')).toBe(true);
    expect(rpcCalls).toEqual([{ name: 'teammate_directory', args: { p_offset: 0, p_limit: 500 } }]);
  });
  it('does not select recruiting_teams.slack_url when loading team posts', async () => {
    const { selections } = setup(false);
    const result = await loadTeamDirectory();
    expect(result.ok).toBe(true); if (!result.ok) throw new Error('Unexpected failure');
    expect(selections.some(columns => columns.includes('slack_url'))).toBe(false);
    expect(result.recruitingReady).toBe(true);
  });
  it('omits incomplete and uncontactable listings before sending any directory pages to the client', async () => {
    const { ranges } = setup(false, true);
    const result = await loadTeamDirectory();
    expect(result.ok).toBe(true); if (!result.ok) throw new Error('Unexpected failure');
    expect(result.profiles).toHaveLength(1010);
    expect(result.profiles.some(profile => ['person-0', 'person-500', 'person-1012'].includes(profile.id))).toBe(false);
    expect(ranges).toHaveLength(3);
  });
  it('never selects other users from profiles for the directory list', async () => {
    const { session, tables } = setup(false);
    await loadTeamDirectory();
    expect(tables.filter(table => table === 'profiles')).toHaveLength(1);
    expect(session.from).toHaveBeenCalledWith('profiles');
    expect(session.rpc).toHaveBeenCalledWith('teammate_directory', expect.objectContaining({ p_offset: 0, p_limit: 500 }));
    expect(session.rpc).toHaveBeenCalledWith('team_post_posters');
  });
  it('loads team post posters (contact + name + avatar) even when they are not in the listed directory', async () => {
    const hiddenPoster: PosterRow = {
      id: 'hidden-owner',
      full_name: 'Flacko Jordy',
      avatar_url: 'https://cdn.example.test/flacko.png',
      linkedin_url: 'https://www.linkedin.com/in/flacko',
      github_url: null,
      instagram_url: null,
    };
    setup(false, false, [hiddenPoster]);
    const result = await loadTeamDirectory();
    expect(result.ok).toBe(true); if (!result.ok) throw new Error('Unexpected failure');
    expect(result.profiles.some(profile => profile.id === 'hidden-owner')).toBe(false);
    expect(result.posters).toEqual([{
      id: 'hidden-owner',
      name: 'Flacko Jordy',
      avatarUrl: 'https://cdn.example.test/flacko.png',
      linkedinUrl: 'https://www.linkedin.com/in/flacko',
      githubUrl: null,
      instagramUrl: null,
    }]);
  });
  it('tolerates a missing team_post_posters migration without failing the directory', async () => {
    setup(false, false, 'missing');
    const result = await loadTeamDirectory();
    expect(result.ok).toBe(true); if (!result.ok) throw new Error('Unexpected failure');
    expect(result.posters).toEqual([]);
  });
});
