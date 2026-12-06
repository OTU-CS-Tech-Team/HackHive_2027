/* eslint-disable @next/next/no-img-element -- shop and hardware images come from Storage */
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { ActionForm } from "@/components/ActionForm";
import { ApplicationAnswers, ApplicationStatus } from "@/components/ApplicationView";
import { RoleApplicationCard } from "@/components/RoleApplicationView";
import { ScheduleSection } from "@/components/sections/ScheduleSection";
import { APPLICATION_ROLES, ROLE_LABELS } from "@/lib/application/role-schema";
import { avatarOf, beeName } from "@/lib/avatar";
import { getDashboardAccess, type DashboardAccess } from "@/lib/dashboard/access";
import {
  loadApplicationTab,
  loadBeeTab,
  loadCheckoutTab,
  loadHuntTab,
  loadPassportTab,
  loadProfileTab,
  loadShopTab,
} from "@/lib/dashboard/tab-data";
import { MAX_PENDING_REQUESTS } from "@/lib/itemRequests";
import { formatDateTime, formatDay, formatTime } from "@/lib/time";
import { DashboardBackgroundSelection } from "@/components/dashboard/DashboardBackgroundManager";
import { DashboardFrame } from "@/components/dashboard/DashboardFrame";
import { ProfileNav } from "@/components/dashboard/ProfileNav";
import { saveEmergencyInfo, saveProfile, mintCheckinToken } from "./actions";
import { ItemRequestForm } from "./ItemRequestForm";
import { Passport } from "./Passport";
import { PirateMapHunt } from "@/components/dashboard/PirateMapHunt";
import { isHuntOpen, HUNT_OPENS_AT } from "@/lib/pirate-map-scene";
import { HuntLocked } from "@/components/dashboard/HuntLocked";
import { AvatarPicker } from "./avatar/AvatarPicker";
import {
  isTab,
  parseProfileView,
  PASSPORT_HREF,
  profileHref,
  type Tab,
} from "@/components/dashboard/tabs";

export const metadata: Metadata = { title: "Dashboard | HackHive 2027" };

const card = "rounded-lg border border-neutral-200 p-5";
const input = "w-full rounded border border-neutral-300 px-3 py-2";
const muted = "text-sm text-neutral-600";
// Status pills, the same shape as the admin pages' badges.
const pill = "inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset";

type SearchParams = Promise<{
  tab?: string | string[];
  view?: string | string[];
  preview?: string | string[];
}>;

export default function DashboardPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<main className="mx-auto max-w-6xl px-4 pt-24">Loading…</main>}>
      <DashboardShell searchParams={searchParams} />
    </Suspense>
  );
}

/**
 * Session shell: private-cached access + chrome that does not await `searchParams`.
 * Tab switches keep the sidebar/header mounted; only the panel Suspense streams.
 */
async function DashboardShell({ searchParams }: { searchParams: SearchParams }) {
  const access = await getDashboardAccess();
  if (!access) {
    const { tab: requested, view: requestedView } = await searchParams;
    // Old ?tab=passport links still deep-link after sign-in.
    if (requested === "passport") {
      redirect(`/auth/login?next=${encodeURIComponent(profileHref("passport"))}`);
    }
    const wanted = typeof requested === "string" && isTab(requested) ? requested : "schedule";
    const next =
      wanted === "profile"
        ? profileHref(parseProfileView(requestedView))
        : wanted === "schedule"
          ? "/dashboard?tab=schedule"
          : `/dashboard?tab=${wanted}`;
    redirect(`/auth/login?next=${encodeURIComponent(next)}`);
  }

  return (
    <DashboardFrame
      allowed={access.allowed}
      isAdmin={access.isAdmin}
      fullName={access.fullName}
      avatarUrl={access.avatarUrl}
    >
      <Suspense fallback={<p className={muted}>Loading…</p>}>
        <DashboardTabPanel searchParams={searchParams} access={access} />
      </Suspense>
    </DashboardFrame>
  );
}

async function DashboardTabPanel({
  searchParams,
  access,
}: {
  searchParams: SearchParams;
  access: DashboardAccess;
}) {
  const { tab: requested, view: requestedView, preview: requestedPreview } = await searchParams;
  const previewing = requestedPreview === "hacker";

  // Old header/deep links used ?tab=passport; fold them into Profile > Passport.
  if (requested === "passport") {
    redirect(profileHref("passport", { preview: previewing }));
  }

  const wanted: Tab = typeof requested === "string" && isTab(requested) ? requested : "schedule";
  const profileView = parseProfileView(requestedView);

  const previewingHacker = access.isAdmin && previewing;
  const effectiveAdmin = access.isAdmin && !previewingHacker;
  // Same gating as before: preview does not shrink an admin's allowed tabs.
  const allowed = access.allowed;
  const tab = allowed.includes(wanted) ? wanted : allowed[0];
  if (tab === "team") redirect("/dashboard/team");

  const requestKey = `${typeof requested === "string" ? requested : ""}|${typeof requestedView === "string" ? requestedView : ""}|${typeof requestedPreview === "string" ? requestedPreview : ""}`;
  const profile = { full_name: access.fullName, avatar_url: access.avatarUrl };
  // Passport still drives the sunflower background even though it lives under Profile.
  const backgroundTab = tab === "profile" && profileView === "passport" ? "passport" : tab;

  return (
    <>
      <DashboardBackgroundSelection tab={backgroundTab} requestKey={requestKey} />
      {/* isHuntOpen() reads the current time — only evaluate it on the hunt tab so
          other ?tab= navigations stay prefetchable / privately cacheable. */}
      {tab === "hunt" && <HuntPanel effectiveAdmin={effectiveAdmin} />}
      {tab === "schedule" && <ScheduleSection />}
      {tab === "application" && <ApplicationTab userId={access.userId} />}
      {tab === "checkout" && <CheckoutTab userId={access.userId} />}
      {tab === "shop" && <ShopTab userId={access.userId} />}
      {tab === "bee" && <BeeTab userId={access.userId} />}
      {tab === "profile" && (
        <section>
          <h2 className="mb-1 text-2xl font-bold">Profile</h2>
          <p className={`mb-4 ${muted}`}>{access.email}</p>
          <ProfileNav active={profileView} previewingHacker={previewingHacker} />
          {profileView === "passport" ? (
            <PassportTab userId={access.userId} profile={profile} />
          ) : (
            <PersonalInfoTab userId={access.userId} teamFinder={allowed.includes("team")} />
          )}
        </section>
      )}
    </>
  );
}

async function HuntPanel({ effectiveAdmin }: { effectiveAdmin: boolean }) {
  const huntLocked = !effectiveAdmin && !isHuntOpen();
  return (
    <>
      {!huntLocked && <PirateMapHunt />}
      <HuntTab />
      {huntLocked && <HuntLocked opensAt={HUNT_OPENS_AT.getTime()} />}
    </>
  );
}

// The wardrobe. Unlike the passport, a missing avatar column is an error here:
// there'd be nowhere to save the bee.
async function BeeTab({ userId }: { userId: string }) {
  const { data, error } = await loadBeeTab(userId);
  if (error) {
    return (
      <p role="alert">
        Your wardrobe couldn&apos;t be loaded.{" "}
        <Link href={PASSPORT_HREF} className="underline">
          Back to your passport
        </Link>
      </p>
    );
  }
  return <AvatarPicker saved={avatarOf(data?.avatar)} savedName={beeName(data?.avatar)} />;
}

// Every application they've made: hacker, judge, mentor and volunteer each get their own card.
async function ApplicationTab({ userId }: { userId: string }) {
  const { hacker, hackerError, roleApps, roleError } = await loadApplicationTab(userId);
  const missingRoles = APPLICATION_ROLES.filter((role) => !roleApps.some((app) => app.role === role));
  const count = (hacker ? 1 : 0) + roleApps.length;

  return (
    <section className="space-y-4">
      <h2 className="text-2xl font-bold">{count > 1 ? "My applications" : "My application"}</h2>
      {hacker ? (
        <>
          <ApplicationStatus application={hacker} />
          <ApplicationAnswers application={hacker} />
        </>
      ) : (
        <p className={muted}>
          {hackerError ? `${hackerError}. ` : "You haven't applied as a hacker. "}
          <Link href="/apply" className="underline">
            Apply as a Hacker
          </Link>
        </p>
      )}
      {roleError && (
        <p role="alert" className="rounded-md border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          Your judge, mentor and volunteer applications couldn&apos;t be loaded. Refresh to try again.
        </p>
      )}
      {roleApps.map((app) => (
        <RoleApplicationCard key={app.id} application={app} />
      ))}
      {!roleError && missingRoles.length > 0 && (
        <p className={muted}>
          Want to help run HackHive too?{" "}
          {missingRoles.map((role, i) => (
            <span key={role}>
              {i > 0 && " or "}
              <Link href={`/apply/${role}`} className="underline">
                {ROLE_LABELS[role].title}
              </Link>
            </span>
          ))}
          .
        </p>
      )}
    </section>
  );
}

// Badges are the events a hacker was scanned into for points; missions are every
// event worth points. Both come from the same tables the admin scanner writes.
async function PassportTab({
  userId,
  profile,
}: {
  userId: string;
  profile: { full_name: string | null; avatar_url: string | null } | null;
}) {
  // QR mint writes a fresh token — keep it outside the private cache.
  const [data, qr] = await Promise.all([loadPassportTab(userId), mintCheckinToken()]);
  const { balance, earned, events, bee } = data;

  return (
    <Passport
      fullName={profile?.full_name ?? null}
      avatarUrl={profile?.avatar_url ?? null}
      avatar={avatarOf(bee?.avatar)}
      points={balance?.balance ?? 0}
      badges={earned.map((row) => ({ id: row.event_id as string, label: row.reason }))}
      missions={events.map((event) => ({
        id: event.id,
        title: event.title,
        points: event.points,
        when: `${formatDay(event.starts_at).slice(0, 3)} ${formatTime(event.starts_at)}`,
      }))}
      initialQrDataUrl={qr}
    />
  );
}

async function CheckoutTab({ userId }: { userId: string }) {
  const { hardware, requests, queuePositions } = await loadCheckoutTab(userId);

  return (
    <section>
      <h2 className="mb-1 text-2xl font-bold">Hardware checkout</h2>
      <p className={`mb-4 ${muted}`}>Borrow from the help desk with your passport. Bring it back before judging.</p>
      {/* Live stock, if admins track it under Hardware. Without it there's nothing to
          show here: the full MLH list is in the request form below. */}
      {hardware.length ? (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {hardware.map((item) => (
            <li key={item.id} className={`${card} flex flex-col ${item.stock === 0 ? "bg-neutral-50" : ""}`}>
              {item.image_url && (
                <img src={item.image_url} alt="" className={`mb-3 h-32 w-full rounded-md object-cover ${item.stock === 0 ? "opacity-50 grayscale" : ""}`} />
              )}
              <h3 className="font-semibold [overflow-wrap:anywhere]">{item.name}</h3>
              {item.description && <p className={muted}>{item.description}</p>}
              {item.stock !== null && (
                <p className="mt-auto pt-3">
                  <span className={`${pill} ${item.stock === 0 ? "bg-neutral-100 text-neutral-600 ring-neutral-300" : "bg-green-50 text-green-800 ring-green-300"}`}>
                    {item.stock === 0 ? "All checked out" : `${item.stock} available`}
                  </span>
                </p>
              )}
            </li>
          ))}
        </ul>
      ) : null}
      <ItemRequests requests={requests} queuePositions={queuePositions} />
    </section>
  );
}

// The hacker's pending item requests with their place in the queue, and the form to
// send another, up to MAX_PENDING_REQUESTS waiting. Once an organizer accepts or
// rejects a request it leaves the queue; the hacker hears the decision by email, and
// it's kept under a collapsed "Past requests" in case that email goes missing.
function ItemRequests({
  requests,
  queuePositions,
}: {
  requests: {
    id: string;
    items: unknown;
    created_at: string;
    status: string;
    reviewed_at: string | null;
    admin_note: string | null;
  }[];
  queuePositions: { id: string; queue_position: number }[];
}) {
  const pending = requests.filter((request) => request.status === "pending");
  // Reviewed ones leave the queue but stay on record below, newest first, in case the
  // decision email never arrives.
  const past = requests
    .filter((request) => request.status !== "pending")
    .sort((a, b) => (b.reviewed_at ?? "").localeCompare(a.reviewed_at ?? ""));
  const positionOf = new Map(queuePositions.map((row) => [row.id, row.queue_position]));

  return (
    <section className={`${card} mt-8`}>
      <h3 className="mb-1 text-lg font-semibold">Request items</h3>
      <p className={`mb-4 ${muted}`}>
        Need hardware or forgot your toothbrush? Send a request and an organizer will email you once it&apos;s been reviewed.
      </p>
      {pending.length > 0 && (
        <div className="mb-6">
          <h4 className="mb-2 text-sm font-semibold text-neutral-600">
            Waiting for review <span className="tabular-nums opacity-70">{pending.length}</span>
          </h4>
          <ul className="divide-y divide-neutral-200 border-y border-neutral-200">
            {pending.map((request) => {
              const position = positionOf.get(request.id);
              return (
                <li key={request.id} className="py-3 [overflow-wrap:anywhere]">
                  <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-neutral-600">
                    <span className={`${pill} bg-amber-50 text-amber-900 ring-amber-300`}>
                      {position ? `#${position} in the queue` : "In the queue"}
                    </span>
                    <span>Sent {formatDateTime(request.created_at)}</span>
                  </p>
                  <ul className="mt-2 flex flex-wrap gap-2" aria-label="Items">
                    {(request.items as { name: string; quantity: number }[]).map((item, i) => (
                      <li key={i} className="inline-flex items-baseline gap-1.5 rounded-md border border-neutral-200 bg-neutral-50 px-2.5 py-1 text-sm">
                        <span className="font-semibold tabular-nums">{item.quantity}×</span>
                        {item.name}
                      </li>
                    ))}
                  </ul>
                </li>
              );
            })}
          </ul>
        </div>
      )}
      {pending.length < MAX_PENDING_REQUESTS ? (
        <ItemRequestForm
          pendingCount={pending.length}
          // Hardware is one of each, so anything already waiting can't be picked again.
          requestedHardware={pending.flatMap((request) =>
            (request.items as { category: string; name: string }[])
              .filter((item) => item.category === "hardware")
              .map((item) => item.name),
          )}
        />
      ) : (
        <p className="rounded-md border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          You have {MAX_PENDING_REQUESTS} requests in the queue. You can send another once an organizer has reviewed one of them.
        </p>
      )}
      {past.length > 0 && (
        <details className="mt-6 border-t border-neutral-200 pt-4">
          <summary className="cursor-pointer text-sm font-semibold text-neutral-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-600">
            Past requests <span className="tabular-nums opacity-70">{past.length}</span>
          </summary>
          <ul className="mt-3 divide-y divide-neutral-200 border-y border-neutral-200">
            {past.map((request) => (
              <li key={request.id} className="py-3 [overflow-wrap:anywhere]">
                <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-neutral-600">
                  <span
                    className={`${pill} ${request.status === "accepted" ? "bg-green-50 text-green-800 ring-green-300" : "bg-red-50 text-red-800 ring-red-300"}`}
                  >
                    {request.status === "accepted" ? "Accepted" : "Not accepted"}
                  </span>
                  {request.reviewed_at && <span>Reviewed {formatDateTime(request.reviewed_at)}</span>}
                </p>
                <ul className="mt-2 flex flex-wrap gap-2" aria-label="Items">
                  {(request.items as { name: string; quantity: number }[]).map((item, i) => (
                    <li key={i} className="inline-flex items-baseline gap-1.5 rounded-md border border-neutral-200 bg-neutral-50 px-2.5 py-1 text-sm">
                      <span className="font-semibold tabular-nums">{item.quantity}×</span>
                      {item.name}
                    </li>
                  ))}
                </ul>
                {request.admin_note && (
                  <p className="mt-2 text-sm">
                    <span className="font-medium">Organizer note:</span> {request.admin_note}
                  </p>
                )}
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}

async function HuntTab() {
  const hunt = await loadHuntTab();
  return (
    <section>
      <h2 className="mb-1 text-2xl font-bold">Scavenger hunt</h2>
      <p className={`mb-4 ${muted}`}>Found one? Show it at the help desk with your passport to claim the points.</p>
      {hunt.length ? (
        <ol className="flex flex-col divide-y">
          {hunt.map((item) => (
            <li key={item.id} className="py-3">
              <p className="flex justify-between gap-2 font-semibold">
                {item.name}
                <span className="text-sm font-medium text-neutral-600">{item.points} pts</span>
              </p>
              {item.clue && <p className={muted}>{item.clue}</p>}
            </li>
          ))}
        </ol>
      ) : (
        <p className={muted}>The hunt starts during the event.</p>
      )}
    </section>
  );
}

async function ShopTab({ userId }: { userId: string }) {
  const { points, shop } = await loadShopTab(userId);
  return (
    <section>
      <h2 data-panel className="mb-1 text-2xl font-bold">Points shop</h2>
      <p className={`mb-4 ${muted}`}>You have {points} pts. Redeem at the help desk. They scan your passport.</p>
      {shop.length ? (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {shop.map((item) => (
            <li key={item.id} className={`rounded border p-4 ${points < item.cost || item.stock === 0 ? "opacity-50" : ""}`}>
              {item.image_url && <img src={item.image_url} alt="" className="mb-3 h-32 w-full rounded object-cover" />}
              <h3 className="font-semibold">{item.name}</h3>
              {item.description && <p className={muted}>{item.description}</p>}
              <p className="mt-2 text-sm font-medium">
                {item.cost} pts
                {item.stock !== null && ` · ${item.stock === 0 ? "Sold out" : `${item.stock} left`}`}
              </p>
            </li>
          ))}
        </ul>
      ) : (
        <p className={muted}>The shop opens closer to the event.</p>
      )}
    </section>
  );
}

// teamFinder: accepted hackers and admins. Judges, mentors and volunteers get the profile without the teammate bits.
async function PersonalInfoTab({ userId, teamFinder }: { userId: string; teamFinder: boolean }) {
  const { profile, emergency, balance, history } = await loadProfileTab(userId);

  return (
    <>
      {!emergency && (
        <p className="mb-6 rounded border border-amber-300 bg-amber-50 p-3">
          Add an emergency contact below before the event. Organizers only see it if they need to.
        </p>
      )}

      <div className="mb-6">
        <section className={card}>
          <h3 className="text-lg font-semibold">Points</h3>
          <p className="mb-4 text-4xl font-bold">{balance?.balance ?? 0}</p>
          {history?.length ? (
            <ul className="max-h-60 divide-y overflow-y-auto text-sm">
              {history.map((row) => (
                <li key={row.id} className="flex justify-between py-2">
                  <span>
                    {row.reason}
                    <span className="block text-xs text-neutral-500">{formatDateTime(row.created_at)}</span>
                  </span>
                  <span className={row.amount > 0 ? "text-emerald-700" : "text-red-700"}>
                    {row.amount > 0 ? "+" : ""}
                    {row.amount}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className={muted}>Go to events and workshops to earn points.</p>
          )}
        </section>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className={card}>
          <h3 className="mb-4 text-lg font-semibold">Profile</h3>
          {teamFinder && (
            <p className={`mb-4 ${muted}`}>
              <Link href="/dashboard/team/profile" className="underline">
                Edit your teammate profile
              </Link>{" "}
              to add skills, project ideas, and the roles you&apos;re looking for.
            </p>
          )}
          <ActionForm action={saveProfile} submitLabel="Save profile">
            <label>
              Name
              <input name="full_name" defaultValue={profile?.full_name ?? ""} className={input} />
            </label>
            <label>
              School
              <input name="school" defaultValue={profile?.school ?? ""} className={input} />
            </label>
            <label>
              LinkedIn
              <input name="linkedin_url" type="url" placeholder="https://linkedin.com/in/…" defaultValue={profile?.linkedin_url ?? ""} className={input} />
            </label>
            <label>
              GitHub
              <input name="github_url" type="url" placeholder="https://github.com/…" defaultValue={profile?.github_url ?? ""} className={input} />
            </label>
            <label>
              Instagram
              <input name="instagram_url" type="url" placeholder="https://instagram.com/…" defaultValue={profile?.instagram_url ?? ""} className={input} />
            </label>
            <label>
              Slack profile (optional)
              <input
                name="slack_url"
                type="url"
                maxLength={500}
                placeholder="https://your-workspace.slack.com/team/U123ABC"
                defaultValue={profile?.slack_url ?? ""}
                className={input}
              />
            </label>
            {teamFinder && (
              <label className="flex items-center gap-2">
                <input name="looking_for_team" type="checkbox" defaultChecked={profile?.looking_for_team ?? false} />
                I&apos;m looking for teammates (shows your profile and provided social links to other hackers)
              </label>
            )}
          </ActionForm>
        </section>

        <section className={card}>
          <h3 className="mb-1 text-lg font-semibold">Emergency info</h3>
          <p className={`mb-4 ${muted}`}>Private. Only organizers can see it, when they scan your passport.</p>
          <ActionForm action={saveEmergencyInfo} submitLabel="Save emergency info">
            <label>
              Contact name
              <input name="contact_name" required defaultValue={emergency?.contact_name ?? ""} className={input} />
            </label>
            <label>
              Contact phone
              <input name="contact_phone" type="tel" required defaultValue={emergency?.contact_phone ?? ""} className={input} />
            </label>
            <label>
              Relationship
              <input name="relationship" defaultValue={emergency?.relationship ?? ""} className={input} />
            </label>
            <label>
              Allergies, conditions, medication
              <textarea name="medical_notes" rows={3} defaultValue={emergency?.medical_notes ?? ""} className={input} />
            </label>
          </ActionForm>
        </section>
      </div>
    </>
  );
}
