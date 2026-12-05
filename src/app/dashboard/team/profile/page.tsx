import { Suspense } from 'react';
import Link from 'next/link';
import { requireTeamAccess } from '@/lib/team/access';
import { DashboardSidebar, TABS, type Tab } from '@/components/dashboard/DashboardSidebar';
import { PROFILE_COLUMNS } from '@/lib/team/load-directory';
import { teamProfile, type TeamProfileRow } from '@/lib/team/profiles';
import { WaterfallBackdrop } from '@/components/dashboard/WaterfallBackdrop';
import { BackgroundToggle } from '@/components/dashboard/BackgroundToggle';
import { ProfileEditor } from './ProfileEditor';
import styles from '../team.module.css';

export const metadata = { title: 'Your teammate profile | HackHive 2027' };
export default function ProfilePage({ searchParams }: { searchParams: Promise<{ returnTo?: string }> }) {
  return (
    <Suspense fallback={<main className="mx-auto max-w-6xl px-4 pt-24">Loading…</main>}>
      <ProfileShell searchParams={searchParams} />
    </Suspense>
  );
}

type TeamAccess = Extract<Awaited<ReturnType<typeof requireTeamAccess>>, { ok: true }>;

async function ProfileShell({ searchParams }: { searchParams: Promise<{ returnTo?: string }> }) {
  const access = await requireTeamAccess('/dashboard/team/profile');
  if (!access.ok) return <p role="alert">Your profile couldn&apos;t be loaded. <Link href="/dashboard/team">Back to browsing</Link></p>;
  const allowed = Object.keys(TABS) as Tab[];

  return (
    <div className="pt-24 md:grid md:grid-cols-[17rem_minmax(0,1fr)]">
      <WaterfallBackdrop region="bottom" />
      <BackgroundToggle />
      <DashboardSidebar allowed={allowed} active="team" />
      <div data-panel className="mx-4 mt-6 overflow-hidden rounded-2xl bg-white/80 shadow-lg backdrop-blur-sm md:mx-8 md:mt-0">
        <main data-panel className={`${styles.page} min-w-0`}>
          <div className={styles.container}>
            <Suspense fallback={<p role="status">Loading your teammate profile…</p>}>
              <Editor access={access} searchParams={searchParams} />
            </Suspense>
          </div>
        </main>
      </div>
    </div>
  );
}

async function Editor({ access, searchParams }: { access: TeamAccess; searchParams: Promise<{ returnTo?: string }> }) {
  const [{ data: own, error }, { data: membership, error: membershipError }] = await Promise.all([
    access.session.from('profiles').select(`${PROFILE_COLUMNS},looking_for_team`).eq('id', access.user.id).maybeSingle(),
    access.session.from('team_memberships').select('id').eq('user_id', access.user.id).maybeSingle(),
  ]);
  if (error || !own || membershipError) return <div className={styles.empty}><h3>Profile tools are temporarily unavailable</h3><p>You can still browse and manage your existing listing. Try the editor again later.</p><Link href="/dashboard/team" className={styles.secondary}>Back to teammate finder</Link></div>;
  const { returnTo } = await searchParams;
  const safeReturn = typeof returnTo === 'string' && (returnTo === '/dashboard/team' || returnTo.startsWith('/dashboard/team?')) ? returnTo : '/dashboard/team';
  return <ProfileEditor own={teamProfile(own as unknown as TeamProfileRow)} listed={own.looking_for_team === true} hasTeam={!!membership} returnTo={safeReturn} />;
}
