import { Suspense } from "react";
import Link from "next/link";
import { requireTeamAccess } from "@/lib/team/access";
import { PROFILE_COLUMNS } from "@/lib/team/load-directory";
import { missingListingFields } from "@/lib/team/listing";
import { teamProfile, type TeamProfileRow } from "@/lib/team/profiles";
import { ProfileEditor } from "./ProfileEditor";
import styles from "../team.module.css";

export const metadata = { title: "Your teammate profile | HackHive 2027" };

type Search = Promise<{ returnTo?: string; focus?: string }>;

export default function ProfilePage({ searchParams }: { searchParams: Search }) {
  return (
    <Suspense fallback={<p role="status">Loading your teammate profile…</p>}>
      <ProfileShell searchParams={searchParams} />
    </Suspense>
  );
}

type TeamAccess = Extract<Awaited<ReturnType<typeof requireTeamAccess>>, { ok: true }>;

async function ProfileShell({ searchParams }: { searchParams: Search }) {
  const access = await requireTeamAccess("/dashboard/team/profile");
  if (!access.ok) {
    return (
      <p role="alert">
        Your profile couldn&apos;t be loaded. <Link href="/dashboard/team">Back to browsing</Link>
      </p>
    );
  }
  return <Editor access={access} searchParams={searchParams} />;
}

async function Editor({ access, searchParams }: { access: TeamAccess; searchParams: Search }) {
  const [{ data: own, error }, { data: membership, error: membershipError }] = await Promise.all([
    access.session.from("profiles").select(`${PROFILE_COLUMNS},looking_for_team`).eq("id", access.user.id).maybeSingle(),
    access.session.from("team_memberships").select("team_id").eq("user_id", access.user.id).maybeSingle(),
  ]);
  if (error || !own || membershipError) {
    return (
      <div className={styles.empty}>
        <h3>Profile tools are temporarily unavailable</h3>
        <p>You can still browse and manage your existing listing. Try the editor again later.</p>
        <Link href="/dashboard/team" className={styles.secondary}>
          Back to teammate finder
        </Link>
      </div>
    );
  }
  // Owning a recruiting post still creates a membership; only joining someone else's team locks listing.
  let joinedOtherTeam = false;
  if (membership?.team_id) {
    const { data: owned, error: ownedError } = await access.session.from("recruiting_teams")
      .select("id").eq("id", membership.team_id).eq("owner_id", access.user.id).maybeSingle();
    if (ownedError) {
      return (
        <div className={styles.empty}>
          <h3>Profile tools are temporarily unavailable</h3>
          <p>You can still browse and manage your existing listing. Try the editor again later.</p>
          <Link href="/dashboard/team" className={styles.secondary}>
            Back to teammate finder
          </Link>
        </div>
      );
    }
    joinedOtherTeam = !owned;
  }
  const { returnTo, focus } = await searchParams;
  const safeReturn = typeof returnTo === "string" && (returnTo === "/dashboard/team" || returnTo.startsWith("/dashboard/team?")) ? returnTo : "/dashboard/team";
  const row = own as unknown as TeamProfileRow;
  // teamProfile() shows a blank name as "Hacker"; the editor needs the real value.
  const profile = { ...teamProfile(row), name: row.full_name?.trim() ?? "" };
  return (
    <ProfileEditor
      own={profile}
      listed={row.looking_for_team === true && !missingListingFields(row).length}
      hasTeam={joinedOtherTeam}
      returnTo={safeReturn}
      focus={typeof focus === "string" ? focus : undefined}
    />
  );
}
