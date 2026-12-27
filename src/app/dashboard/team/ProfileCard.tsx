/* eslint-disable @next/next/no-img-element -- OAuth/Storage profile avatars */
import type { TeamProfile } from '@/lib/team/profiles';
import { TEAM_GOALS } from '@/lib/team/profiles';
import { primaryContact } from '@/lib/team/contacts';
import styles from './team.module.css';

const EXPERIENCE = { first: 'First hackathon', returning: 'Returning hacker' } as const;

export function experienceLabel(experience: TeamProfile['experience']) {
  return experience ? EXPERIENCE[experience] : null;
}

export function Avatar({ profile, large = false }: { profile: TeamProfile; large?: boolean }) {
  const tone = Array.from(profile.id).reduce((sum, letter) => sum + letter.charCodeAt(0), 0) % 3;
  return profile.avatarUrl ? <img src={profile.avatarUrl} alt="" loading="lazy" referrerPolicy="no-referrer" className={`${styles.avatar} ${large ? styles.avatarLarge : ''}`} />
    : <span className={`${styles.avatar} ${large ? styles.avatarLarge : ''}`} data-tone={tone} aria-hidden="true">{profile.name.split(' ').slice(0, 2).map(word => Array.from(word)[0]).join('')}</span>;
}

export function ProfileRow({ profile, onOpen }: { profile: TeamProfile; onOpen: () => void }) {
  const experience = experienceLabel(profile.experience);
  const meta = [profile.school || null, experience].filter(Boolean).join(' · ');
  return <button type="button" className={styles.personRow} onClick={onOpen}>
    <Avatar profile={profile} />
    <div className={styles.personMain}>
      <span className={styles.personName}>{profile.name}</span>
      <span className={styles.personMeta}>{meta || 'School not added'}</span>
      {!!profile.roles.length && <div className={styles.chipGroup}>{profile.roles.map(role => <span className={`${styles.chip} ${styles.role}`} key={role}>{role}</span>)}</div>}
    </div>
    {profile.goal && <span className={styles.personGoal}>{TEAM_GOALS[profile.goal]}</span>}
  </button>;
}

export function ProfileCard({ profile, saved = false, reasons = [], preview = false, disabled = false, onSave }: {
  profile: TeamProfile; saved?: boolean; reasons?: string[]; preview?: boolean; disabled?: boolean;
  onSave?: () => void;
}) {
  const contact = primaryContact(profile);
  const links = [['LinkedIn', profile.linkedinUrl], ['GitHub', profile.githubUrl], ['Instagram', profile.instagramUrl]]
    .filter(([label, href]) => href && label !== contact?.label);
  const experience = experienceLabel(profile.experience);
  return <article className={`${styles.card} ${styles.profileDetail}`}>
    <div className={styles.detailHead}>
      <Avatar profile={profile} large />
      <div className={styles.cardIdentity}>
        <h3>{profile.name}</h3>
        <p className={styles.cardSchool}>{[profile.school || 'School not added', experience].filter(Boolean).join(' · ')}</p>
        {profile.goal && <p className={styles.small}>{TEAM_GOALS[profile.goal]}</p>}
      </div>
      {!preview && onSave && <button type="button" className={styles.save} aria-label={`${saved ? 'Unsave' : 'Save'} ${profile.name}`} aria-pressed={saved} disabled={disabled} onClick={onSave}>
        <svg aria-hidden="true" width="19" height="21" viewBox="0 0 20 22" fill={saved ? 'currentColor' : 'none'}><path d="M4 2h12v18l-6-4-6 4V2Z" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" /></svg>
      </button>}
    </div>
    <span className={styles.label}>About</span>
    <p className={styles.bio}>{profile.bio || 'Open to project ideas.'}</p>
    {!!profile.roles.length && <><span className={styles.label}>Can help with</span><div className={styles.chipGroup}>{profile.roles.map(role => <span className={`${styles.chip} ${styles.role}`} key={role}>{role}</span>)}</div></>}
    {!!profile.skills.length && <><span className={styles.label}>Skills</span><div className={styles.chipGroup}>{profile.skills.map(skill => <span className={styles.chip} key={skill}>{skill}</span>)}</div></>}
    {!!profile.seeking.length && <><span className={styles.label}>Looking for</span><div className={styles.chipGroup}>{profile.seeking.map(role => <span className={styles.chip} key={role}>{role}</span>)}</div></>}
    {!!profile.interests.length && <><span className={styles.label}>Interested in</span><div className={styles.chipGroup}>{profile.interests.map(value => <span className={styles.chip} key={value}>{value}</span>)}</div></>}
    {!!reasons.length && <p className={styles.match}>✦ {reasons[0]}</p>}
    <div className={styles.cardFooter}>
      {!!links.length && <div className={styles.socials}>{links.map(([label, href]) => <a key={label} href={href!} target="_blank" rel="noopener noreferrer" aria-label={`${label}: ${profile.name} (opens in a new tab)`}>{label}</a>)}</div>}
      {preview ? <p className={styles.small}>{contact ? `Hackers will reach you on ${contact.label}.` : 'Add a contact link so hackers can reach you.'}</p>
        : contact ? <a className={`${styles.primary} ${styles.full}`} href={contact.href} target="_blank" rel="noopener noreferrer" aria-label={`${contact.label === 'Slack' ? 'Message' : 'Connect'} on ${contact.label}: ${profile.name} (opens in a new tab)`}>{contact.label === 'Slack' ? 'Message on Slack' : `Connect on ${contact.label}`}</a>
        : <p className={styles.contactMissing}>No contact link yet</p>}
      <div className={styles.footerMeta}>
        {profile.confirmedAt && <p className={styles.confirmed}>Confirmed {new Date(profile.confirmedAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'America/Toronto' })}</p>}
      </div>
    </div>
  </article>;
}
