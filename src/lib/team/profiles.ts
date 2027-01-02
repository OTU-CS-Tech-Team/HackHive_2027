export type TeamProfileRow = {
  id: string; full_name: string | null; school: string | null; avatar_url: string | null;
  github_url: string | null; linkedin_url: string | null; instagram_url: string | null;
  looking_for_team?: boolean;
  /** Present on some DB rows / directory RPCs; unused by the app (Slack retired). */
  slack_url?: string | null;
  team_bio?: string; team_skills?: string[]; team_roles?: string[]; team_seeking?: string[];
  team_interests?: string[]; team_goal?: TeamGoal | null; team_experience?: 'first' | 'returning' | null;
  team_found?: boolean; team_confirmed_at?: string | null;
};

export type TeamProfile = {
  id: string; name: string; school: string; avatarUrl: string | null;
  githubUrl: string | null; linkedinUrl: string | null; instagramUrl: string | null;
  bio: string; skills: string[]; roles: string[]; seeking: string[]; interests: string[];
  goal: TeamGoal | null; experience: 'first' | 'returning' | null; confirmedAt: string | null;
};

export const TEAM_ROLES = ['Frontend', 'Backend', 'Design', 'AI / ML', 'Hardware', 'Mobile', 'Product', 'Pitching'] as const;
export const TEAM_GOALS = { learn: 'Learn & ship', compete: 'Aim for a prize', both: 'Learn & compete' } as const;
/** The parts of a card a hacker needs before it can be listed, in the order the editor shows them. */
export type ListingField = 'name' | 'idea' | 'skills' | 'goal' | 'contact';
export type TeamGoal = keyof typeof TEAM_GOALS;
export type Bookmark = { id: string; target_id: string; saved: boolean };
export type RecruitingTeam = {
  id: string; owner_id: string; name: string; pitch: string; roles_needed: string[];
  interests: string[]; goal: TeamGoal; capacity: number; status: 'recruiting' | 'closed'; created_at: string;
  spots_needed?: number | null;
};
/** Public fields for owners of recruiting team posts (independent of hacker-card listing). */
export type TeamPostPoster = {
  id: string; name: string; avatarUrl: string | null;
  linkedinUrl: string | null; githubUrl: string | null; instagramUrl: string | null;
};
export type TeamMember = { id: string; team_id: string; user_id: string; display_name: string };
export type TeamDirectoryData = {
  own: TeamProfile; missing: ListingField[]; listed: boolean; found: boolean; upgraded: boolean; profiles: TeamProfile[];
  bookmarks: Bookmark[]; teams: RecruitingTeam[]; members: TeamMember[]; posters: TeamPostPoster[]; recruitingReady: boolean;
};

export function tags(value: string): string[] {
  return [...new Map(value.split(',').map(item => item.trim()).filter(Boolean).map(item => [item.toLowerCase(), item])).values()];
}

const shared = (a: string[], b: string[]) => a.filter(value => b.some(other => normalized(value) === normalized(other)));
export function matchReasons(own: TeamProfile, profile: TeamProfile): string[] {
  const reasons: string[] = [];
  const offers = shared(profile.roles, own.seeking);
  const needs = shared(profile.seeking, own.roles);
  const interests = shared(profile.interests, own.interests);
  if (offers.length) reasons.push(`Offers ${offers.slice(0, 2).join(' + ')} — roles you're looking for`);
  if (needs.length) reasons.push(`Looking for your ${needs.slice(0, 2).join(' + ')} skills`);
  if (interests.length) reasons.push(`Shared interest: ${interests.slice(0, 2).join(', ')}`);
  if (own.goal && own.goal === profile.goal) reasons.push(`Shared goal: ${TEAM_GOALS[own.goal]}`);
  return reasons;
}

export function safeWebUrl(value: string | null): string | null {
  if (!value?.trim()) return null;
  try {
    const url = new URL(value.trim());
    return (url.protocol === "https:" || url.protocol === "http:") && !url.username && !url.password ? url.href : null;
  } catch { return null; }
}

export function teamProfile(row: TeamProfileRow): TeamProfile {
  return {
    id: row.id, name: row.full_name?.trim() || "Hacker", school: row.school?.trim() || "",
    avatarUrl: safeWebUrl(row.avatar_url),
    githubUrl: safeWebUrl(row.github_url), linkedinUrl: safeWebUrl(row.linkedin_url), instagramUrl: safeWebUrl(row.instagram_url),
    bio: row.team_bio ?? '', skills: row.team_skills ?? [], roles: row.team_roles ?? [],
    seeking: row.team_seeking ?? [], interests: row.team_interests ?? [], goal: row.team_goal ?? null,
    experience: row.team_experience ?? null, confirmedAt: row.team_confirmed_at ?? null,
  };
}

export function teamPostPoster(row: {
  id: string; full_name: string | null; avatar_url: string | null;
  linkedin_url: string | null; github_url: string | null; instagram_url: string | null;
}): TeamPostPoster {
  return {
    id: row.id,
    name: row.full_name?.trim() || 'Hacker',
    avatarUrl: safeWebUrl(row.avatar_url),
    linkedinUrl: safeWebUrl(row.linkedin_url),
    githubUrl: safeWebUrl(row.github_url),
    instagramUrl: safeWebUrl(row.instagram_url),
  };
}

const normalized = (value: string) => value.trim().toLocaleLowerCase("en-US");

export function teamSchools(profiles: TeamProfile[]) {
  const schools = new Map<string, string>();
  for (const { school } of profiles) if (school && !schools.has(normalized(school))) schools.set(normalized(school), school);
  return [...schools].map(([value, label]) => ({ value, label })).sort((a, b) => a.label.localeCompare(b.label, "en"));
}

export function filterTeammates(profiles: TeamProfile[], search: string, school: string, githubOnly: boolean) {
  const words = normalized(search).split(/\s+/).filter(Boolean);
  return profiles.filter(profile => {
    const text = normalized(`${profile.name} ${profile.school} ${profile.bio} ${profile.skills.join(' ')} ${profile.roles.join(' ')} ${profile.interests.join(' ')}`);
    return words.every(word => text.includes(word))
      && (!school || normalized(profile.school) === school)
      && (!githubOnly || !!profile.githubUrl);
  }).sort((a, b) => a.name.localeCompare(b.name, "en") || a.id.localeCompare(b.id));
}
