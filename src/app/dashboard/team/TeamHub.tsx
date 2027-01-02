'use client';
import { useEffect } from 'react';
import { type TeamDirectoryData } from '@/lib/team/profiles';
import { TeamDirectory } from './TeamDirectory';
import { ListingControl } from './ListingControl';
import { RecruitingBoard } from './RecruitingBoard';
import { resolveTeamHubView, teamHubHref, teamHubParams, updateTeamQuery, useTeamSearchParams } from './team-query';
import styles from './team.module.css';

export function TeamHub({ data }: { data: TeamDirectoryData }) {
  const params = useTeamSearchParams();
  const view = resolveTeamHubView(params.get('view'), data.upgraded);
  const hasTeamPost = data.teams.some(team => team.owner_id === data.own.id);
  const ownedTeamIds = new Set(data.teams.filter(team => team.owner_id === data.own.id).map(team => team.id));
  // Only membership on a team you don't own locks listing; owning a post does not.
  const hasTeam = data.members.some(member => member.user_id === data.own.id && !ownedTeamIds.has(member.team_id));
  const openTeams = data.teams.filter(team => team.status === 'recruiting').length;
  const visibleProfiles = new Set(data.profiles.map(profile => profile.id));
  const tabs = [{ id: 'people', label: 'Hackers', count: data.profiles.length }, ...(data.upgraded ? [
    { id: 'teams', label: 'Team posts', count: openTeams },
    { id: 'saved', label: 'Saved', count: data.bookmarks.filter(mark => mark.saved && visibleProfiles.has(mark.target_id)).length },
  ] : [])];
  const clean = teamHubParams(params);
  const returnTo = '/dashboard/team' + (clean.toString() ? `?${clean.toString()}` : '');

  // Soft-nav from other dashboard tabs can leave a leftover tab= param in the URL.
  // Keep shown/filters — only strip tab= (resetCount=false).
  useEffect(() => {
    if (!new URLSearchParams(window.location.search).has('tab')) return;
    updateTeamQuery({}, false);
  }, []);

  return <>
    <ListingControl profile={data.own} listed={data.listed} missing={data.missing} upgraded={data.upgraded} hasTeam={hasTeam}
      hasTeamPost={hasTeamPost}
      editorHref={`/dashboard/team/profile?returnTo=${encodeURIComponent(returnTo)}`} />
    {!data.upgraded && <p className={styles.notice}>Richer profiles and team recruitment are coming soon. You can still browse hackers and manage your listing.</p>}
    <nav className={styles.tabs} aria-label="Teammate finder views">{tabs.map(tab => {
      const href = teamHubHref({ view: tab.id === 'people' ? null : tab.id }, params);
      return <a key={tab.id} href={href} className={styles.tab} aria-current={view === tab.id ? 'page' : undefined}
        onClick={event => { if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return; event.preventDefault(); updateTeamQuery({ view: tab.id === 'people' ? null : tab.id }); }}>{tab.label}{tab.count > 0 && <span className={styles.count}>{tab.count.toLocaleString('en-US')}</span>}</a>;
    })}</nav>
    {view === 'people' || view === 'saved' ? <TeamDirectory profiles={data.profiles} own={data.own} bookmarks={data.bookmarks} upgraded={data.upgraded} savedOnly={view === 'saved'} /> : <RecruitingBoard data={data} />}
  </>;
}
