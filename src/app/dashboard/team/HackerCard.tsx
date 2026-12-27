import type { TeamProfile } from '@/lib/team/profiles';
import { Avatar } from './ProfileCard';
import styles from './hacker-card.module.css';

const ROLES_SHOWN = 2;

/** A portrait card in the hacker grid. Opens the full profile. */
export function HackerCard({ profile, onOpen }: { profile: TeamProfile; onOpen: () => void }) {
  const extra = profile.roles.length - ROLES_SHOWN;
  return <button type="button" className={styles.card} aria-haspopup="dialog" onClick={onOpen}>
    <Avatar profile={profile} large />
    <span className={styles.name}>{profile.name}</span>
    <span className={styles.school}>{profile.school || 'School not added'}</span>
    <span className={styles.about}>{profile.bio || 'Open to project ideas.'}</span>
    {!!profile.roles.length && <span className={styles.roles}>
      {profile.roles.slice(0, ROLES_SHOWN).map(role => <span className={styles.role} key={role}>{role}</span>)}
      {extra > 0 && <span className={styles.more}>+{extra}<span className={styles.srOnly}> more {extra === 1 ? 'role' : 'roles'}</span></span>}
    </span>}
  </button>;
}
