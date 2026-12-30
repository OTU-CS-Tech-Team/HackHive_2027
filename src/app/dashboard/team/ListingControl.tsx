'use client';
import Link from 'next/link';
import { useEffect, useRef, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { type ListingField, type TeamProfile } from '@/lib/team/profiles';
import { Avatar } from './ProfileCard';
import { DiscoverabilitySwitch } from './DiscoverabilitySwitch';
import { setTeamListing, type TeamActionResult } from './actions';
import { updateTeamQuery } from './team-query';
import styles from './team.module.css';
import own from './discoverability.module.css';

const MISSING_LABELS: Record<ListingField, string> = {
  name: 'Your name', idea: 'What you want to build', skills: 'A role or skill', goal: 'Your goal', contact: 'A contact link',
};

export function ListingControl({ profile, listed, missing, upgraded, hasTeam, hasTeamPost, editorHref }: {
  profile: TeamProfile; listed: boolean; missing: ListingField[]; upgraded: boolean; hasTeam: boolean; hasTeamPost: boolean; editorHref: string;
}) {
  const [pending, startTransition] = useTransition();
  const [result, setResult] = useState<TeamActionResult | null>(null);
  const [needed, setNeeded] = useState<ListingField[]>([]);
  // Holds the switch where the person put it until the refreshed listing arrives.
  const [override, setOverride] = useState<boolean | null>(null);
  const [lastListed, setLastListed] = useState(listed);
  if (lastListed !== listed) { setLastListed(listed); setOverride(null); }
  const toggleRef = useRef<HTMLButtonElement>(null);
  const router = useRouter();
  // hasTeam = joined someone else's team (locks listing). Owning a team post does not.
  const onTeam = hasTeam;
  const visible = !onTeam && (override ?? listed);

  const save = (next: boolean, options: { found?: boolean; confirm?: boolean } = {}) => {
    if (pending) return;
    const before = override;
    setResult(null); setNeeded([]); setOverride(next);
    startTransition(async () => {
      try {
        const response = await setTeamListing(next, options.found ?? false);
        if (response.ok) {
          setResult(options.confirm ? { ok: true, message: "Confirmed. You're still visible to other hackers." } : response);
          router.refresh();
          return;
        }
        setOverride(before);
        if (response.missing?.length) setNeeded(response.missing); else setResult(response);
      } catch {
        setOverride(before);
        setResult({ ok: false, message: "Couldn't change your visibility. Try again." });
      }
    });
  };
  const toggle = () => {
    if (!visible && upgraded && missing.length) { setResult(null); setNeeded(missing); return; }
    save(!visible);
  };
  const focusHref = (field: ListingField) => `${editorHref}&focus=${field}`;

  return <>
    <section className={styles.ownPanel} aria-label="Your teammate listing">
      <div className={styles.ownIdentity}><Avatar profile={profile} /><div>
        <div className={styles.ownName}>{profile.name}{onTeam ? <> <span className={styles.badge}>On a team</span></> : hasTeamPost ? <> <span className={styles.badge}>Recruiting</span></> : null}</div>
        <p className={own.status}>{onTeam ? "Hidden while you're on a team." : visible ? 'Other hackers can find you here.' : "Other hackers can't see your profile."}</p>
        {visible && upgraded && <div className={own.reconfirm}>
          <span>Still looking?</span>
          <button type="button" className={own.textButton} aria-disabled={pending || undefined} onClick={() => save(true, { confirm: true })}>Confirm</button>
          <button type="button" className={own.textButton} aria-disabled={pending || undefined} onClick={() => save(false, { found: true })}>I found a team</button>
        </div>}
      </div></div>
      <div className={own.actions}>
        {upgraded ? <Link href={editorHref} className={styles.secondary}>Edit profile</Link> : <Link href="/dashboard?tab=profile" className={styles.secondary}>Edit links</Link>}
        {hasTeamPost && <button type="button" className={styles.quiet} onClick={() => updateTeamQuery({ view: 'teams', focus: 'mine' })}>Your team</button>}
        {!onTeam && <div className={own.control}>
          <span className={own.controlLabel} aria-hidden="true">Discoverability</span>
          <DiscoverabilitySwitch ref={toggleRef} checked={visible} busy={pending} state={pending ? 'Saving…' : undefined} onToggle={toggle} />
        </div>}
      </div>
    </section>
    {!!needed.length && <MissingPanel fields={needed} hrefFor={focusHref} onClose={() => { setNeeded([]); toggleRef.current?.focus(); }} />}
    {result && <p role={result.ok ? 'status' : 'alert'} className={own.feedback}>{result.message}</p>}
  </>;
}

function MissingPanel({ fields, hrefFor, onClose }: { fields: ListingField[]; hrefFor: (field: ListingField) => string; onClose: () => void }) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => { heading.current?.focus(); }, []);
  return (
    <section className={own.missing} aria-labelledby="listing-missing" onKeyDown={event => { if (event.key === 'Escape') onClose(); }}>
      <h2 id="listing-missing" ref={heading} tabIndex={-1}>Add {fields.length === 1 ? 'this' : 'these'} before you go visible</h2>
      <ul>{fields.map(field => <li key={field}><Link href={hrefFor(field)}>{MISSING_LABELS[field]}</Link></li>)}</ul>
      <div className={own.missingActions}>
        <Link href={hrefFor(fields[0])} className={own.finish}>Finish profile</Link>
        <button type="button" className={own.dismiss} onClick={onClose}>Not now</button>
      </div>
    </section>
  );
}
