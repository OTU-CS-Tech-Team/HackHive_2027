import { contactText, contactUrl, CONTACTS, type ContactId } from '@/lib/team/contacts';
import { missingListingFields } from '@/lib/team/listing';
import { TEAM_ROLES, type ListingField, type TeamProfile } from '@/lib/team/profiles';
import { addTags } from '@/lib/team/tag-input';

export type ProfileDraft = Pick<TeamProfile, 'name' | 'school' | 'bio' | 'roles' | 'skills' | 'seeking' | 'interests' | 'goal' | 'experience'> & {
  /** Contact fields as typed: a username or a link. */
  links: Record<ContactId, string>;
  /** Text still in the tag inputs, not added yet. */
  typing: { skills: string; interests: string };
  visible: boolean;
};

export function draftFrom(own: TeamProfile, visible: boolean): ProfileDraft {
  const { name, school, bio, roles, skills, seeking, interests, goal, experience } = own;
  return { name, school, bio, roles, skills, seeking, interests, goal, experience, visible,
    links: { linkedin: contactText('linkedin', own.linkedinUrl), github: contactText('github', own.githubUrl), instagram: contactText('instagram', own.instagramUrl) },
    typing: { skills: '', interests: '' } };
}

/** The draft with any half-typed tags added, as it will be saved. */
export function settle(draft: ProfileDraft): ProfileDraft {
  return { ...draft, skills: addTags(draft.skills, draft.typing.skills).tags, interests: addTags(draft.interests, draft.typing.interests).tags,
    typing: { skills: '', interests: '' } };
}

const inOrder = (roles: string[]) => TEAM_ROLES.filter(role => roles.includes(role));

/** Equal strings mean there is nothing to save. */
export function snapshot(draft: ProfileDraft): string {
  return JSON.stringify([draft.name.trim(), draft.school.trim(), draft.bio.trim(), inOrder(draft.roles), draft.skills, inOrder(draft.seeking),
    draft.interests, draft.goal, draft.experience, draft.visible, CONTACTS.map(({ id }) => contactUrl(id, draft.links[id]) ?? draft.links[id].trim()),
    draft.typing.skills.trim(), draft.typing.interests.trim()]);
}

export function missingFrom(draft: ProfileDraft, slackUrl: string | null): ListingField[] {
  return missingListingFields({ full_name: draft.name, team_bio: draft.bio, team_skills: draft.skills, team_roles: draft.roles, team_goal: draft.goal, slack_url: slackUrl,
    linkedin_url: contactUrl('linkedin', draft.links.linkedin) ?? null, github_url: contactUrl('github', draft.links.github) ?? null,
    instagram_url: contactUrl('instagram', draft.links.instagram) ?? null });
}

export function previewOf(draft: ProfileDraft, own: TeamProfile): TeamProfile {
  const { name, school, bio, roles, skills, seeking, interests, goal, experience } = draft;
  return { ...own, school, bio, roles, skills, seeking, interests, goal, experience, name: name.trim() || 'Your name',
    linkedinUrl: contactUrl('linkedin', draft.links.linkedin) ?? null, githubUrl: contactUrl('github', draft.links.github) ?? null,
    instagramUrl: contactUrl('instagram', draft.links.instagram) ?? null };
}

export function toFormData(draft: ProfileDraft): FormData {
  const form = new FormData();
  form.set('full_name', draft.name); form.set('school', draft.school); form.set('team_bio', draft.bio);
  form.set('team_skills', draft.skills.join(', ')); form.set('team_interests', draft.interests.join(', '));
  draft.roles.forEach(role => form.append('team_roles', role));
  draft.seeking.forEach(role => form.append('team_seeking', role));
  form.set('team_goal', draft.goal ?? ''); form.set('team_experience', draft.experience ?? '');
  for (const { id } of CONTACTS) form.set(`${id}_url`, contactUrl(id, draft.links[id]) ?? '');
  if (draft.visible) form.set('looking_for_team', 'on');
  return form;
}
