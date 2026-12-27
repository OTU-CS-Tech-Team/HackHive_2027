import { safeSlackProfileUrl, safeWebUrl, TEAM_GOALS, TEAM_ROLES, type ListingField, type TeamProfileRow } from './profiles';

export const LISTING_COLUMNS = 'full_name,team_bio,team_skills,team_roles,team_goal,slack_url,linkedin_url,github_url,instagram_url';
export type ListingProfile = Pick<TeamProfileRow, 'full_name' | 'team_bio' | 'team_skills' | 'team_roles' | 'team_goal' | 'slack_url'>
  & Partial<Pick<TeamProfileRow, 'linkedin_url' | 'github_url' | 'instagram_url'>>;

const ISSUES: Record<ListingField, string> = {
  name: 'Add your name before making your profile discoverable.',
  idea: 'Describe what you would like to build in at least 10 characters before making your profile discoverable.',
  skills: 'Add at least one skill or choose a role you can take on before making your profile discoverable.',
  goal: 'Choose your hackathon goal before making your profile discoverable.',
  contact: 'Add a LinkedIn, GitHub or Instagram link so teammates can contact you.',
};

const LABELS: Record<ListingField, string> = {
  name: 'your name', idea: 'what you want to build', skills: 'a role or skill', goal: 'your goal', contact: 'a contact link',
};

// Only publishing needs a complete card. Hidden drafts can be saved at any stage.
export function missingListingFields(profile: ListingProfile): ListingField[] {
  const missing: ListingField[] = [];
  if (!profile.full_name?.trim()) missing.push('name');
  if ((profile.team_bio?.trim().length ?? 0) < 10) missing.push('idea');
  const hasSkill = profile.team_skills?.some(skill => skill.trim().length > 0);
  const hasRole = profile.team_roles?.some(role => TEAM_ROLES.some(option => option === role));
  if (!hasSkill && !hasRole) missing.push('skills');
  if (!profile.team_goal || !Object.hasOwn(TEAM_GOALS, profile.team_goal)) missing.push('goal');
  // Slack links saved before the editor dropped that field still count.
  const contactable = safeSlackProfileUrl(profile.slack_url ?? null)
    || [profile.linkedin_url, profile.github_url, profile.instagram_url].some(url => safeWebUrl(url ?? null));
  if (!contactable) missing.push('contact');
  return missing;
}

export function teammateListingIssue(profile: ListingProfile): string | null {
  const [first] = missingListingFields(profile);
  return first ? ISSUES[first] : null;
}

/** "your goal and a contact link" */
export function describeMissing(fields: ListingField[]): string {
  const labels = fields.map(field => LABELS[field]);
  return labels.length < 2 ? labels.join('') : `${labels.slice(0, -1).join(', ')} and ${labels.at(-1)}`;
}
