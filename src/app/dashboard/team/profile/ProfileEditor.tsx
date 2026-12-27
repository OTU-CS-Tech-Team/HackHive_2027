'use client';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { useCallback, useEffect, useRef, useState, useTransition } from 'react';
import { flushSync } from 'react-dom';
import { useRouter } from 'next/navigation';
import { CONTACTS, contactUrl } from '@/lib/team/contacts';
import { describeMissing } from '@/lib/team/listing';
import { TEAM_GOALS, type ListingField, type TeamGoal, type TeamProfile } from '@/lib/team/profiles';
import { ProfileCard } from '../ProfileCard';
import { Modal } from '../Modal';
import { saveTeammateProfile, setTeamListing } from '../actions';
import { DiscoverabilityCard, readiness } from './DiscoverabilityCard';
import { draftFrom, missingFrom, previewOf, settle, snapshot, toFormData, type ProfileDraft } from './draft';
import { ContactField, Required, RoleChips, Section, Segments, TextField } from './fields';
import { TagInput } from './TagInput';
import { useLeaveGuard } from './useLeaveGuard';
import styles from './editor.module.css';

const BIO_MAX = 280;
const FIELDS: ListingField[] = ['name', 'idea', 'skills', 'goal', 'contact'];
const GOALS = Object.entries(TEAM_GOALS).map(([value, label]) => ({ value: value as TeamGoal, label }));
const EXPERIENCE = [{ value: 'first', label: 'First hackathon' }, { value: 'returning', label: "I've hacked before" }, { value: '', label: 'Prefer not to say' }] as const;

type Status = { kind: 'idle' } | { kind: 'saved'; message: string } | { kind: 'error'; message: string; retry: boolean };

export function ProfileEditor({ own, listed, hasTeam, returnTo, focus }: { own: TeamProfile; listed: boolean; hasTeam: boolean; returnTo: string; focus?: string }) {
  const stored = draftFrom(own, listed && !hasTeam);
  const storedKey = snapshot(stored);
  const [saved, setSaved] = useState(stored);
  const [draft, setDraft] = useState(stored);
  const [seenKey, setSeenKey] = useState(storedKey);
  const [status, setStatus] = useState<Status>({ kind: 'idle' });
  const [checked, setChecked] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [announcement, setAnnouncement] = useState('');
  const [pending, startTransition] = useTransition();
  const form = useRef<HTMLFormElement>(null);
  const router = useRouter();

  const dirty = snapshot(draft) !== snapshot(saved);
  // Fresh server data (after a save, or a change made elsewhere) replaces the baseline, never unsaved typing.
  if (seenKey !== storedKey) {
    setSeenKey(storedKey); setSaved(stored);
    if (!dirty) setDraft(stored);
  }
  const { held, release } = useLeaveGuard(dirty);
  const missing = missingFrom(draft, own.slackUrl);
  const preview = previewOf(draft, own);

  const jumpTo = useCallback((selector: string) => {
    const field = form.current?.querySelector(selector);
    if (!field) return;
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    field.scrollIntoView({ block: 'center', behavior: still ? 'auto' : 'smooth' });
    field.querySelector<HTMLElement>('input:checked, input, textarea')?.focus({ preventScroll: true });
  }, []);
  const jumpToField = useCallback((field: ListingField) => jumpTo(`[data-field="${field}"]`), [jumpTo]);
  useEffect(() => {
    const field = FIELDS.find(item => item === focus);
    if (field) jumpToField(field);
  }, [focus, jumpToField]);

  const update = (changes: Partial<ProfileDraft>) => {
    setDraft(current => ({ ...current, ...changes }));
    if (status.kind !== 'idle') setStatus({ kind: 'idle' });
    const after = missingFrom({ ...draft, ...changes }, own.slackUrl);
    if (after.length !== missing.length) setAnnouncement(readiness(after));
  };
  const fail = (message: string, retry = false) => { setStatus({ kind: 'error', message, retry }); setChecked(true); };
  const discard = () => { setDraft(saved); setStatus({ kind: 'idle' }); setChecked(false); setAnnouncement('Changes discarded.'); };

  const toggleVisible = () => {
    if (!draft.visible && missing.length) {
      fail(`Add ${describeMissing(missing)} first.`);
      jumpToField(missing[0]);
      return;
    }
    update({ visible: !draft.visible });
  };

  const save = () => {
    if (pending || !dirty) return;
    const next = settle(draft);
    setDraft(next);
    const badLink = CONTACTS.find(({ id }) => contactUrl(id, next.links[id]) === undefined);
    const gaps = missingFrom(next, own.slackUrl);
    if (!next.name.trim()) { fail('Add your name to save.'); jumpToField('name'); return; }
    if (badLink) { fail(`Check your ${badLink.label} link.`); jumpTo(`[data-link="${badLink.id}"]`); return; }
    if (next.visible && gaps.length) { fail(`Add ${describeMissing(gaps)}, or turn off Discoverability.`); jumpToField(gaps[0]); return; }
    setStatus({ kind: 'idle' });
    startTransition(async () => {
      try {
        const response = await saveTeammateProfile(toFormData(next));
        if (!response.ok) { fail(response.message); if (response.missing?.length) jumpToField(response.missing[0]); return; }
        const visible = response.listed ?? next.visible;
        const message = visible ? "Saved. You're visible to other hackers." : gaps.length || hasTeam ? 'Saved.' : "Saved. You're still hidden.";
        setSaved({ ...next, visible });
        setDraft(current => current.visible === next.visible ? { ...current, visible } : current);
        setChecked(false); setStatus({ kind: 'saved', message }); setAnnouncement(message);
        router.refresh();
      } catch { fail('Your profile could not be saved. Try again.', true); }
    });
  };

  const goVisible = () => {
    if (pending) return;
    startTransition(async () => {
      try {
        const response = await setTeamListing(true);
        if (!response.ok) { fail(response.message); return; }
        setSaved(current => ({ ...current, visible: true })); setDraft(current => ({ ...current, visible: true }));
        setStatus({ kind: 'saved', message: response.message }); setAnnouncement(response.message);
        router.refresh();
      } catch { fail("Couldn't change your visibility. Try again."); }
    });
  };

  const leave = () => {
    const anchor = held;
    // Clear the draft first so the guard is gone before the click is replayed.
    flushSync(() => { release(); discard(); });
    if (anchor?.isConnected) anchor.click(); else router.push(returnTo);
  };

  const canGoVisible = status.kind === 'saved' && !dirty && !saved.visible && !missing.length && !hasTeam;
  const changing = draft.visible !== saved.visible;
  const saveLabel = status.kind === 'error' && status.retry && dirty ? 'Try again' : changing ? (draft.visible ? 'Save and go visible' : 'Save and hide') : 'Save changes';
  const barText = pending ? 'Saving…' : status.kind === 'error' ? status.message
    : dirty ? (changing ? (draft.visible ? 'Not visible until you save' : 'Still visible until you save') : 'Unsaved changes')
    : status.kind === 'saved' ? status.message : 'All changes saved';
  const left = BIO_MAX - draft.bio.length;

  return (
    <div className={styles.root}>
      <Link href={returnTo} className={styles.back}><ArrowLeft size={16} aria-hidden="true" />Back to teammate finder</Link>
      <header className={styles.head}>
        <div><h1>Edit your teammate profile</h1><p>This is the card other hackers see. Your email is never shown.</p></div>
        <button type="button" className={`${styles.secondary} ${styles.previewButton}`} onClick={() => setPreviewOpen(true)}>Preview card</button>
      </header>
      <div className={styles.grid}>
        <form ref={form} noValidate onSubmit={event => { event.preventDefault(); save(); }}>
          <DiscoverabilityCard visible={draft.visible} live={saved.visible && !dirty} hasTeam={hasTeam} missing={missing} onToggle={toggleVisible} onJump={jumpToField} />

          <Section title="About you">
            <div className={styles.pair}>
              <div data-field="name">
                <TextField label={<>Name <Required /></>} value={draft.name} maxLength={100} autoComplete="name" onChange={name => update({ name })}
                  error={checked && !draft.name.trim() ? 'Add your name.' : undefined} />
              </div>
              <TextField label="School" value={draft.school} maxLength={100} autoComplete="organization" onChange={school => update({ school })} />
            </div>
            <div className={styles.field} data-field="idea">
              <label htmlFor="profile-idea" className={styles.label}>What do you want to build? <Required /></label>
              <textarea id="profile-idea" className={styles.input} rows={4} maxLength={BIO_MAX} value={draft.bio} placeholder="A campus accessibility tool, a first hardware project…"
                aria-describedby="profile-idea-help" aria-invalid={checked && draft.visible && missing.includes('idea') ? true : undefined}
                onChange={event => {
                  update({ bio: event.target.value });
                  const remaining = BIO_MAX - event.target.value.length;
                  if (remaining <= 20 && remaining !== left) setAnnouncement(`${remaining} characters left`);
                }} />
              <p id="profile-idea-help" className={styles.help}>{draft.bio.trim().length < 10 ? 'At least 10 characters.' : `${draft.bio.length}/${BIO_MAX}`}</p>
            </div>
            <Segments legend="Hackathon experience" name="experience" options={[...EXPERIENCE]} value={draft.experience ?? ''} onChange={value => update({ experience: value || null })} />
          </Section>

          <div data-field="skills">
            <Section title="What you bring" note="Pick a role or add a skill. Required to go visible.">
              <RoleChips legend="Roles you can take on" selected={draft.roles} onChange={roles => update({ roles })} />
              <TagInput label="Skills" noun="skill" placeholder="Type a skill, press Enter" tags={draft.skills} text={draft.typing.skills} announce={setAnnouncement}
                onChange={(skills, text) => update({ skills, typing: { ...draft.typing, skills: text } })} />
            </Section>
          </div>

          <Section title="Who you're looking for">
            <div data-field="goal"><Segments legend={<>Your goal <Required /></>} name="goal" options={GOALS} value={draft.goal} onChange={goal => update({ goal })} /></div>
            <RoleChips legend="Roles you need" selected={draft.seeking} onChange={seeking => update({ seeking })} />
            <TagInput label="Project interests" noun="interest" placeholder="Type an interest, press Enter" tags={draft.interests} text={draft.typing.interests} announce={setAnnouncement}
              onChange={(interests, text) => update({ interests, typing: { ...draft.typing, interests: text } })} />
          </Section>

          <div data-field="contact">
            <Section title="How to reach you" note={own.slackUrl ? 'Hackers can already message you on Slack. Add other links if you like.' : 'Add at least one. Hackers use it to message you. Required to go visible.'}>
              {CONTACTS.map(({ id }) => <ContactField key={id} id={id} value={draft.links[id]} showError={checked} onChange={value => update({ links: { ...draft.links, [id]: value } })} />)}
            </Section>
          </div>

          <div className={styles.saveBar} data-error={status.kind === 'error' || undefined}>
            <p className={styles.saveText} role={status.kind === 'error' ? 'alert' : undefined}>
              {dirty && !pending && status.kind !== 'error' && <span className={styles.dot} aria-hidden="true" />}{barText}
            </p>
            <div className={styles.saveActions}>
              {dirty && <button type="button" className={styles.quiet} disabled={pending} onClick={discard}>Discard</button>}
              {canGoVisible ? <button type="button" className={styles.primary} disabled={pending} onClick={goVisible}>Go visible</button>
                : <button type="submit" className={styles.primary} aria-disabled={!dirty || pending || undefined}>{saveLabel}</button>}
            </div>
          </div>
        </form>
        <aside className={styles.preview} aria-labelledby="card-preview"><h2 id="card-preview">Your card</h2><ProfileCard profile={preview} preview /></aside>
      </div>
      <p className={styles.srOnly} aria-live="polite">{announcement}</p>
      {previewOpen && <Modal title="Your card" onClose={() => setPreviewOpen(false)}><ProfileCard profile={preview} preview /></Modal>}
      {held && <Modal title="Leave without saving?" onClose={release}>
        <p>Your changes will be lost.</p>
        <div className={styles.modalActions}><button type="button" className={styles.primary} onClick={release}>Keep editing</button><button type="button" className={styles.secondary} onClick={leave}>Leave</button></div>
      </Modal>}
    </div>
  );
}
