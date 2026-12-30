'use client';
import { useEffect, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { TEAM_GOALS, TEAM_ROLES, safeSlackProfileUrl, type TeamDirectoryData, type RecruitingTeam } from '@/lib/team/profiles';
import { saveRecruitingTeam, leaveTeam, type TeamActionResult } from './actions';
import { Modal } from './Modal';
import { Icon } from './Icon';
import { SelectControl } from './SelectControl';
import { updateTeamQuery, useTeamSearchParams } from './team-query';
import styles from './team.module.css';

export function RecruitingBoard({ data }: { data: TeamDirectoryData }) {
  const router = useRouter();
  const params = useTeamSearchParams();
  const [pending, startTransition] = useTransition();
  const [feedback, setFeedback] = useState<TeamActionResult | null>(null);
  const [editor, setEditor] = useState<RecruitingTeam | null | undefined>(undefined);
  const membership = data.members.find(member => member.user_id === data.own.id);
  const myTeam = data.teams.find(team => team.owner_id === data.own.id);
  const legacyTeam = data.teams.find(team => team.id === membership?.team_id);
  const canPost = !membership && !myTeam && data.recruitingReady;
  const q = params.get('tq') ?? '', role = params.get('trole') ?? '', goal = params.get('tgoal') ?? '';
  const filtered = q || role || goal;
  const teams = data.teams.filter(team => team.status === 'recruiting' && team.owner_id !== data.own.id &&
    (!role || team.roles_needed.includes(role)) && (!goal || team.goal === goal) &&
    `${team.name} ${team.pitch} ${team.roles_needed.join(' ')} ${team.interests.join(' ')}`.toLowerCase().includes(q.trim().toLowerCase()));
  const act = (work: () => Promise<TeamActionResult>, onSuccess?: () => void) => {
    setFeedback(null);
    startTransition(async () => {
      try { const result = await work(); setFeedback(result); if (result.ok) { onSuccess?.(); router.refresh(); } }
      catch { setFeedback({ ok: false, message: 'Your change could not be saved. Try again.' }); }
    });
  };
  const start = () => { setFeedback(null); setEditor(null); };
  const renderFeedback = () => feedback && <p role={feedback.ok ? 'status' : 'alert'} className={styles.feedback}>{feedback.message}</p>;

  useEffect(() => {
    if (!myTeam || params.get('focus') !== 'mine') return;
    const node = document.getElementById('own-team-post');
    node?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [myTeam, params]);

  return <section aria-labelledby="recruiting-heading">
    <div className={styles.sectionHead}>
      <div>
        <h2 id="recruiting-heading">Team posts</h2>
        <p className={styles.small}>Share your idea, or join a team that needs your skills. Message them on Slack.</p>
      </div>
      {canPost && <button type="button" className={styles.cta} onClick={start}>Post your team</button>}
      {myTeam && <button type="button" className={styles.secondary} onClick={() => { setFeedback(null); setEditor(myTeam); }}>Edit your post</button>}
    </div>
    {!data.recruitingReady && <p className={styles.notice}>Team contact links are being updated. Hacker profiles and saved profiles are still available.</p>}
    {editor === undefined && renderFeedback()}
    {myTeam ? <div id="own-team-post" className={styles.pinnedPost}>
      <div className={styles.pinnedHead}><h3 className={styles.pinnedLabel}>Your team post</h3>
        <div className={styles.inlineActions}>
          <button type="button" className={styles.secondary} disabled={pending || !data.recruitingReady} onClick={() => { setFeedback(null); setEditor(myTeam); }}>Edit</button>
          <button type="button" className={styles.danger} disabled={pending} onClick={() => { if (window.confirm('Remove this recruitment post from the directory?')) act(() => leaveTeam(myTeam.id, true)); }}>Remove</button>
        </div>
      </div>
      <TeamCard team={myTeam} />
    </div> : legacyTeam ? <div className={styles.empty}>
      <h3>You&apos;re on {legacyTeam.name}</h3>
      <p>You can contact other teams on Slack. Leave your existing roster here if you want to publish a new team post.</p>
      <button type="button" className={styles.secondary} disabled={pending} onClick={() => act(() => leaveTeam(legacyTeam.id))}>Leave existing roster</button>
    </div> : null}
    <div className={`${styles.searchRow} ${styles.teamFilters}`}>
      <label className={styles.search}><Icon name="search" /><span className={styles.srOnly}>Search recruiting teams</span><input type="search" maxLength={100} placeholder="Search projects, interests, or roles" value={q} onChange={e => updateTeamQuery({ tq: e.target.value || null })} /></label>
      <div className={styles.sort}><SelectControl label="Open role" value={role} onValueChange={value => updateTeamQuery({ trole: value || null })} options={[{ value: '', label: 'Any open role' }, ...TEAM_ROLES.map(value => ({ value, label: value }))]} /></div>
      <div className={styles.sort}><SelectControl label="Team goal" value={goal} onValueChange={value => updateTeamQuery({ tgoal: value || null })} options={[{ value: '', label: 'Any goal' }, ...Object.entries(TEAM_GOALS).map(([value, label]) => ({ value, label }))]} /></div>
    </div>
    <p className={`${styles.small} ${styles.teamCount}`} role="status">{teams.length} {teams.length === 1 ? 'team' : 'teams'} recruiting</p>
    {teams.length ? <div className={styles.grid}>{teams.map(team => <TeamCard key={team.id} team={team} />)}</div> : <div className={`${styles.empty} ${styles.teamEmpty}`}>
      <h3>{filtered ? 'No teams match these filters' : myTeam ? 'No other teams are recruiting yet' : 'Be the first to post a team'}</h3>
      <p>{filtered ? 'Try a different role or broaden your search.' : myTeam ? 'Your post is live. Check back as more hackers share ideas.' : 'Describe your project idea and who you need. Interested hackers will message you on Slack.'}</p>
      {filtered && <button type="button" className={styles.secondary} onClick={() => updateTeamQuery({ tq: null, trole: null, tgoal: null })}>Clear filters</button>}
      {canPost && !filtered && <button type="button" className={styles.cta} onClick={start}>Post your team</button>}
    </div>}
    {editor !== undefined && <Modal title={editor ? 'Edit team post' : 'Post your team'} onClose={() => setEditor(undefined)}>
      <p className={styles.dialogLead}>Tell hackers what you&apos;re building and who you need. They&apos;ll reach you on Slack — close the post when your team is full.</p>
      <form className={`${styles.form} ${styles.postForm}`} onSubmit={event => { event.preventDefault(); const form = new FormData(event.currentTarget); act(() => saveRecruitingTeam(form), () => { setEditor(undefined); updateTeamQuery({ view: 'teams' }); }); }}>
        {editor && <input type="hidden" name="id" value={editor.id} />}
        <label>Team name<input name="name" required minLength={2} maxLength={60} defaultValue={editor?.name ?? ''} placeholder="Campus compass" /></label>
        <label>Project idea<textarea name="pitch" required minLength={10} maxLength={500} defaultValue={editor?.pitch ?? ''} placeholder="What are you building, and who would you like to build it with?" /></label>
        <fieldset><legend>Roles you&apos;re looking for</legend><div className={styles.chipGroup}>{TEAM_ROLES.map(value => <label className={styles.choice} key={value}><input type="checkbox" name="roles_needed" value={value} defaultChecked={editor?.roles_needed.includes(value) ?? false} />{value}</label>)}</div></fieldset>
        <label>Project interests<input name="interests" maxLength={329} defaultValue={editor?.interests.join(', ') ?? ''} placeholder="Accessibility, games, climate" /><span className={styles.small}>Up to 10 interests, separated by commas.</span></label>
        <label>Slack member profile<input type="url" name="slack_url" required maxLength={500} defaultValue={editor?.slack_url ?? data.own.slackUrl ?? ''} placeholder="https://workspace.slack.com/team/U123ABC" /><span className={styles.small}>Interested hackers will use this link to contact your team.</span></label>
        <div className={styles.formGrid}>
          <label>Team goal<SelectControl label="Team goal" name="goal" defaultValue={editor?.goal ?? 'both'} options={Object.entries(TEAM_GOALS).map(([value, label]) => ({ value, label }))} /></label>
          <label>Team size limit<SelectControl label="Team size limit" name="capacity" defaultValue={String(editor?.capacity ?? 4)} options={[2, 3, 4].map(size => ({ value: String(size), label: `Up to ${size} people` }))} /></label>
        </div>
        <label>How many more people do you need?<SelectControl label="How many more people do you need?" name="spots_needed" defaultValue={editor?.spots_needed != null ? String(editor.spots_needed) : ''} options={[{ value: '', label: 'Choose…' }, { value: '1', label: '1 more' }, { value: '2', label: '2 more' }, { value: '3', label: '3 more' }]} /><span className={styles.small}>Required when you publish or save a team post.</span></label>
        <label>Recruitment<SelectControl label="Recruitment" name="status" defaultValue={editor?.status ?? 'recruiting'} options={[{ value: 'recruiting', label: 'Open to teammates' }, { value: 'closed', label: 'Closed — team complete' }]} /></label>
        {renderFeedback()}
        <button type="submit" className={styles.cta} disabled={pending}>{pending ? 'Saving…' : editor ? 'Save changes' : 'Publish team post'}</button>
      </form>
    </Modal>}
  </section>;
}

function TeamCard({ team }: { team: RecruitingTeam }) {
  const slack = safeSlackProfileUrl(team.slack_url ?? null);
  return <article className={`${styles.card} ${styles.teamCard}`}>
    <div className={styles.cardMeta}>
      <div className={styles.chipGroup}>
        <span className={`${styles.badge} ${team.status === 'closed' ? styles.badgeHidden : styles.badgeLive}`}>{team.status === 'recruiting' ? 'Recruiting' : 'Recruitment closed'}</span>
        {team.spots_needed != null && <span className={styles.badge}>Needs {team.spots_needed} more</span>}
      </div>
      <span className={styles.small}>Up to {team.capacity} people</span>
    </div>
    <h3 className={styles.teamTitle}>{team.name}</h3>
    <p className={styles.bio}>{team.pitch}</p>
    <span className={styles.label}>Looking for</span>
    <div className={styles.chipGroup}>{team.roles_needed.length ? team.roles_needed.map(role => <span className={`${styles.chip} ${styles.role}`} key={role}>{role}</span>) : <span className={styles.small}>Open to different strengths</span>}</div>
    <span className={styles.label}>Interests & goal</span>
    <div className={styles.chipGroup}>{team.interests.map(value => <span className={styles.chip} key={value}>{value}</span>)}<span className={styles.chip}>{TEAM_GOALS[team.goal]}</span></div>
    <div className={styles.cardFooter}>{slack ? <a href={slack} target="_blank" rel="noopener noreferrer" className={`${styles.primary} ${styles.full}`} aria-label={`Message ${team.name} on Slack (opens in a new tab)`}>Message on Slack</a> : <p className={styles.contactMissing}>Slack contact not added</p>}</div>
  </article>;
}
