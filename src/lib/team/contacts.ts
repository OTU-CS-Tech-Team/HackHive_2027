import { safeWebUrl, type TeamProfile } from './profiles';

export const CONTACTS = [
  { id: 'linkedin', label: 'LinkedIn', prefix: 'linkedin.com/in/', base: 'https://www.linkedin.com/in/', handle: /^[\p{L}\p{N}_-]+$/u },
  { id: 'github', label: 'GitHub', prefix: 'github.com/', base: 'https://github.com/', handle: /^[a-z0-9-]+$/i },
  { id: 'instagram', label: 'Instagram', prefix: 'instagram.com/', base: 'https://www.instagram.com/', handle: /^[a-z0-9._]+$/i },
] as const;
export type ContactId = (typeof CONTACTS)[number]['id'];
const contact = (id: ContactId) => CONTACTS.find(item => item.id === id)!;

/** Turns a username, @name or link into a full URL. Empty is null; undefined means it isn't usable. */
export function contactUrl(id: ContactId, input: string): string | null | undefined {
  const value = input.trim();
  if (!value) return null;
  let url: string | null;
  if (value.includes('/')) {
    url = safeWebUrl(/^[a-z][a-z0-9+.-]*:/i.test(value) ? value : `https://${value}`);
    if (url && !new URL(url).hostname.includes('.')) url = null;
  } else {
    const { handle, base } = contact(id);
    const name = value.replace(/^@/, '');
    url = handle.test(name) ? base + encodeURIComponent(name) : null;
  }
  return url && url.length <= 500 ? url : undefined;
}

/** What the field shows for a saved URL: just the username when it fits after the prefix. */
export function contactText(id: ContactId, url: string | null): string {
  if (!url) return '';
  const { prefix, handle } = contact(id);
  const bare = url.replace(/^https?:\/\/(www\.)?/i, '');
  if (!bare.toLowerCase().startsWith(prefix)) return url;
  try {
    const name = decodeURIComponent(bare.slice(prefix.length).replace(/\/$/, ''));
    return handle.test(name) ? name : url;
  } catch { return url; }
}

/** The link a teammate should use first, with its platform name. */
export function primaryContact(profile: Pick<TeamProfile, 'linkedinUrl' | 'githubUrl' | 'instagramUrl'>) {
  const options = [['LinkedIn', profile.linkedinUrl], ['GitHub', profile.githubUrl], ['Instagram', profile.instagramUrl]] as const;
  for (const [label, href] of options) if (href) return { label, href };
  return null;
}

/** Every profile contact link the poster has, for team post cards and similar. */
export function profileContacts(profile: Pick<TeamProfile, 'linkedinUrl' | 'githubUrl' | 'instagramUrl'>): { label: string; href: string }[] {
  return ([['LinkedIn', profile.linkedinUrl], ['GitHub', profile.githubUrl], ['Instagram', profile.instagramUrl]] as const)
    .flatMap(([label, href]) => href ? [{ label, href }] : []);
}
