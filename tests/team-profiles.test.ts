import { describe, expect, it } from 'vitest';
import { filterTeammates, matchReasons, tags, teamProfile } from '@/lib/team/profiles';
import { contactText, contactUrl, primaryContact } from '@/lib/team/contacts';
import { describeMissing, missingListingFields, teammateListingIssue } from '@/lib/team/listing';
import { addTags, tagProblem } from '@/lib/team/tag-input';
import { teammateProfileSchema, recruitingTeamSchema, profileInput } from '@/lib/team/schema';

const row = {
  id: '00000000-0000-4000-8000-000000000001', full_name: 'Alex Builder', school: 'Ontario Tech',
  avatar_url: null, github_url: 'https://github.com/example', linkedin_url: null, instagram_url: null,
  slack_url: 'https://workspace.slack.com/team/U123ABC', email: 'must-not-leak@example.test',
};

describe('richer teammate profiles', () => {
  it('keeps emails out of client data, including legacy profiles', () => {
    const profile = teamProfile(row);
    expect(profile).not.toHaveProperty('email');
    expect(JSON.stringify(profile)).not.toContain('must-not-leak');
    expect(profile.roles).toEqual([]);
    expect(profile.goal).toBeNull();
    expect(profile.confirmedAt).toBeNull();
  });
  it('removes unsafe profile and Slack URLs at the server/client boundary', () => {
    const profile = teamProfile({ ...row, github_url: 'javascript:alert(1)', linkedin_url: 'https://name:password@example.com', slack_url: 'https://slack.com.evil.test/team/U123ABC' });
    expect(profile.githubUrl).toBeNull(); expect(profile.linkedinUrl).toBeNull(); expect(profile.slackUrl).toBeNull();
  });
  it('explains genuine role, interest, and goal overlap without invented percentages', () => {
    const own = { ...teamProfile(row), roles: ['Frontend'], seeking: ['Backend'], interests: ['Accessibility'], goal: 'learn' as const };
    const other = { ...teamProfile(row), roles: ['Backend'], seeking: ['Frontend'], interests: ['accessibility'], goal: 'learn' as const };
    expect(matchReasons(own, other)).toEqual([
      "Offers Backend — roles you're looking for", 'Looking for your Frontend skills', 'Shared interest: accessibility', 'Shared goal: Learn & ship',
    ]);
    expect(matchReasons(teamProfile(row), teamProfile(row))).toEqual([]);
  });
  it('searches roles, skills, ideas and interests as well as names and schools', () => {
    const profile = { ...teamProfile(row), bio: 'A better campus map', roles: ['Frontend'], skills: ['React'], interests: ['Accessibility'] };
    expect(filterTeammates([profile], 'react accessibility', '', false)).toHaveLength(1);
    expect(filterTeammates([profile], 'campus frontend', '', false)).toHaveLength(1);
    expect(filterTeammates([profile], 'React Toronto', '', false)).toHaveLength(0);
  });
  it('normalizes freeform tags without duplicates', () => {
    expect(tags(' React, Python, react , , Figma ')).toEqual(['react', 'Python', 'Figma']);
  });
  it('validates profile fields, tags and roles on the server', () => {
    const form = new FormData();
    form.set('full_name', 'Alex'); form.set('team_roles', 'Frontend'); form.set('team_skills', 'React, react');
    form.set('slack_url', 'https://workspace.slack.com/team/U123ABC');
    const valid = teammateProfileSchema.parse(profileInput(form));
    expect(valid).not.toHaveProperty('slack_url');
    expect(valid.team_skills).toEqual(['react']); expect(valid.team_goal).toBeNull();
    expect(teammateProfileSchema.safeParse({ ...valid, team_roles: ['Unexpected role'] }).success).toBe(false);
    expect(teammateProfileSchema.safeParse({ ...valid, github_url: 'javascript:alert(1)' }).success).toBe(false);
    expect(teammateProfileSchema.safeParse({ ...valid, team_bio: 'x'.repeat(281) }).success).toBe(false);
    expect(teammateProfileSchema.safeParse({ ...valid, team_skills: Array.from({ length: 11 }, (_, index) => String(index)) }).success).toBe(false);
  });
  it('limits team size to the registration limit of four', () => {
    const input = { name: 'A real idea', pitch: 'An accessible campus guide', roles_needed: ['Backend'], interests: ['Accessibility'], goal: 'learn', capacity: 4, spots_needed: 2, status: 'recruiting', slack_url:'https://demo.slack.com/team/U123ABC' };
    expect(recruitingTeamSchema.safeParse(input).success).toBe(true);
    expect(recruitingTeamSchema.safeParse({ ...input, capacity: 5 }).success).toBe(false);
    expect(recruitingTeamSchema.safeParse({ ...input, spots_needed: 4 }).success).toBe(false);
    expect(recruitingTeamSchema.safeParse({ ...input, spots_needed: '' }).success).toBe(false);
    expect(recruitingTeamSchema.safeParse({ ...input, pitch: '' }).success).toBe(false);
    expect(recruitingTeamSchema.safeParse({ ...input, slack_url: '' }).success).toBe(false);
    expect(recruitingTeamSchema.safeParse({ ...input, slack_url: 'https://slack.com.evil.test/team/U123ABC' }).success).toBe(false);
    expect(recruitingTeamSchema.parse({ ...input, slack_url:'https://demo.slack.com/team/U123ABC?source=profile#details' }).slack_url).toBe('https://demo.slack.com/team/U123ABC');
  });
  it('allows incomplete drafts but requires useful, contactable published profiles', () => {
    const draft = profileInput(new FormData());
    draft.full_name = 'Alex';
    expect(teammateProfileSchema.safeParse(draft).success).toBe(true);
    const published = { ...draft, looking_for_team: true, team_bio: 'A campus accessibility guide',
      team_skills: ['Figma'], team_roles: [], team_goal: 'learn' as const, slack_url: null, linkedin_url: 'https://www.linkedin.com/in/alex' };
    expect(teammateListingIssue(published)).toBeNull();
    expect(teammateListingIssue({ ...published, team_skills: [], team_roles: ['Design'] })).toBeNull();
    for (const incomplete of [
      { full_name: '  ' }, { team_bio: '' }, { team_bio: '   short   ' },
      { team_skills: [], team_roles: [] }, { team_skills: ['  '], team_roles: [] },
      { team_goal: null }, { linkedin_url: '' }, { linkedin_url: 'javascript:alert(1)' },
    ]) expect(missingListingFields({ ...published, ...incomplete })).toHaveLength(1);
  });
  it('accepts any one social link, or a Slack link saved earlier, as the contact', () => {
    const base = { full_name: 'Alex', team_bio: 'A campus accessibility guide', team_skills: ['Figma'], team_roles: [], team_goal: 'learn' as const, slack_url: null };
    expect(missingListingFields(base)).toEqual(['contact']);
    for (const contact of [{ linkedin_url: 'https://linkedin.com/in/a' }, { github_url: 'https://github.com/a' }, { instagram_url: 'https://instagram.com/a' }, { slack_url: row.slack_url }])
      expect(missingListingFields({ ...base, ...contact })).toEqual([]);
    expect(missingListingFields({ ...base, slack_url: 'https://example.test/not-slack' })).toEqual(['contact']);
    expect(missingListingFields({ full_name: null, slack_url: null })).toEqual(['name', 'idea', 'skills', 'goal', 'contact']);
    expect(describeMissing(['goal', 'contact'])).toBe('your goal and a contact link');
  });
  it('picks one primary contact, preferring Slack', () => {
    const links = { slackUrl: null, linkedinUrl: null, githubUrl: 'https://github.com/a', instagramUrl: 'https://instagram.com/a' };
    expect(primaryContact(links)?.label).toBe('GitHub');
    expect(primaryContact({ ...links, slackUrl: row.slack_url })?.label).toBe('Slack');
    expect(primaryContact({ ...links, githubUrl: null, instagramUrl: null })).toBeNull();
  });
  it('turns usernames and links into contact URLs and back', () => {
    expect(contactUrl('github', ' @octocat ')).toBe('https://github.com/octocat');
    expect(contactUrl('linkedin', 'linkedin.com/in/alex-b')).toBe('https://linkedin.com/in/alex-b');
    expect(contactUrl('linkedin', 'josé')).toBe('https://www.linkedin.com/in/jos%C3%A9');
    expect(contactUrl('instagram', 'alex.builds')).toBe('https://www.instagram.com/alex.builds');
    expect(contactUrl('github', '  ')).toBeNull();
    for (const bad of ['two words', 'javascript:alert(1)', 'javascript://x.com/%0aalert(1)', 'https://user:pass@github.com/a', 'foo/bar'])
      expect(contactUrl('github', bad)).toBeUndefined();
    expect(contactText('linkedin', 'https://www.linkedin.com/in/jos%C3%A9/')).toBe('josé');
    expect(contactText('github', 'https://github.com/org/repo')).toBe('https://github.com/org/repo');
    expect(contactText('github', null)).toBe('');
  });
  it('adds typed and pasted tags within the limits', () => {
    expect(addTags(['React'], 'Python, react\nFigma,').tags).toEqual(['React', 'Python', 'Figma']);
    expect(tagProblem(addTags(['React'], 'react'), 'skill')).toBe('React is already added.');
    expect(tagProblem(addTags([], 'x'.repeat(33)), 'skill')).toBe('Skipped 1 skill over 32 characters.');
    const many = addTags([], Array.from({ length: 12 }, (_, index) => `tag${index}`).join(','));
    expect(many.tags).toHaveLength(10); expect(many.overflow).toBe(2);
    expect(tagProblem(addTags([], 'React'), 'skill')).toBeNull();
  });
});
