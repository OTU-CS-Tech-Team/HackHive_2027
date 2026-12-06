/* eslint-disable @next/next/no-img-element -- shop and hardware images come from Storage */
import Link from "next/link";
import { ActionForm } from "@/components/ActionForm";
import { ApplicationAnswers, ApplicationStatus } from "@/components/ApplicationView";
import { RoleApplicationCard } from "@/components/RoleApplicationView";
import { Schedule } from "@/components/sections/Schedule";
import { APPLICATION_ROLES, ROLE_LABELS } from "@/lib/application/role-schema";
import { avatarOf, beeName } from "@/lib/avatar";
import { PASSPORT_HREF } from "@/lib/dashboard-tabs";
import type { EventCategory, HackEvent } from "@/lib/content";
import { MAX_PENDING_REQUESTS } from "@/lib/itemRequests";
import { formatDateTime, formatDay, formatTime } from "@/lib/time";
import type { FullHub, HubSession, ItemRequestRow, QueuePosition } from "@/lib/dashboard/load-hub";
import { saveEmergencyInfo, saveProfile } from "./actions";
import { ItemRequestForm } from "./ItemRequestForm";
import { AvatarPicker } from "./avatar/AvatarPicker";
import { Passport } from "./Passport";
import { TeamHub } from "./team/TeamHub";
import { TeamHero } from "./team/TeamHero";
import styles from "./team/team.module.css";

const card = "rounded-lg border border-neutral-200 p-5";
const input = "w-full rounded border border-neutral-300 px-3 py-2";
const muted = "text-sm text-neutral-600";
const pill = "inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset";

export function SchedulePanel({ events, categories }: { events: HackEvent[]; categories: EventCategory[] }) {
  return (
    <section id="schedule" className="scroll-mt-16">
      <h2 className="mb-2 text-2xl font-bold">Schedule</h2>
      <p className="mb-6 text-neutral-600">Times are Eastern. Room changes show up here live.</p>
      <Schedule initialEvents={events} initialCategories={categories} />
    </section>
  );
}

export function ScheduleError() {
  return <p role="alert">The schedule couldn&apos;t be loaded. Refresh to try again.</p>;
}

export function ApplicationPanel({ hub }: { hub: HubSession }) {
  const result = hub.application;
  const roleApps = hub.roleApps;
  const hacker = result.ok ? result.application : null;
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
          {result.ok ? "You haven't applied as a hacker. " : `${result.error}. `}
          <Link href="/apply" className="underline">
            Apply as a Hacker
          </Link>
        </p>
      )}
      {hub.roleError && (
        <p role="alert" className="rounded-md border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          Your judge, mentor and volunteer applications couldn&apos;t be loaded. Refresh to try again.
        </p>
      )}
      {roleApps.map((app) => (
        <RoleApplicationCard key={app.id} application={app} />
      ))}
      {!hub.roleError && missingRoles.length > 0 && (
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

export function PassportPanel({ hub }: { hub: HubSession }) {
  const full = hub.full;
  if (!full) return null;
  return (
    <Passport
      fullName={hub.header?.full_name ?? null}
      avatarUrl={hub.header?.avatar_url ?? null}
      avatar={avatarOf(full.avatar)}
      points={full.balance}
      badges={full.passportEarned.map((row) => ({ id: row.event_id, label: row.reason }))}
      missions={full.passportEvents.map((event) => ({
        id: event.id,
        title: event.title,
        points: event.points,
        when: `${formatDay(event.starts_at).slice(0, 3)} ${formatTime(event.starts_at)}`,
      }))}
      initialQrDataUrl={null}
    />
  );
}

export function CheckoutPanel({ full }: { full: FullHub }) {
  return (
    <section>
      <h2 className="mb-1 text-2xl font-bold">Hardware checkout</h2>
      <p className={`mb-4 ${muted}`}>Borrow from the help desk with your passport. Bring it back before judging.</p>
      {full.hardware.length ? (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {full.hardware.map((item) => (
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
      <ItemRequests requests={full.requests} queuePositions={full.queuePositions} />
    </section>
  );
}

function ItemRequests({ requests, queuePositions }: { requests: ItemRequestRow[]; queuePositions: QueuePosition[] }) {
  const pending = requests.filter((request) => request.status === "pending");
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

export function HuntPanel({ full }: { full: FullHub }) {
  return (
    <section>
      <h2 className="mb-1 text-2xl font-bold">Scavenger hunt</h2>
      <p className={`mb-4 ${muted}`}>Found one? Show it at the help desk with your passport to claim the points.</p>
      {full.hunt.length ? (
        <ol className="flex flex-col divide-y">
          {full.hunt.map((item) => (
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

export function ShopPanel({ full }: { full: FullHub }) {
  const points = full.balance;
  return (
    <section>
      <h2 data-panel className="mb-1 text-2xl font-bold">Points shop</h2>
      <p className={`mb-4 ${muted}`}>You have {points} pts. Redeem at the help desk. They scan your passport.</p>
      {full.shop.length ? (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {full.shop.map((item) => (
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

export function ProfilePanel({ hub }: { hub: HubSession }) {
  const full = hub.full;
  if (!full) return null;
  const profile = full.profile;
  const emergency = full.emergency;
  const teamFinder = hub.allowed.includes("team");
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
          <p className="mb-4 text-4xl font-bold">{full.balance}</p>
          {full.history.length ? (
            <ul className="max-h-60 divide-y overflow-y-auto text-sm">
              {full.history.map((row) => (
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
            <p className={`mb-4 ${muted}`}><Link href="/dashboard/team/profile" className="underline">Edit your teammate profile</Link> to add skills, project ideas, and the roles you&apos;re looking for.</p>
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
              <input name="slack_url" type="url" maxLength={500} placeholder="https://your-workspace.slack.com/team/U123ABC" defaultValue={profile?.slack_url ?? ""} className={input} />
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

export function BeePanel({ full }: { full: FullHub }) {
  if (full.avatarError) {
    return (
      <p role="alert">
        Your wardrobe couldn&apos;t be loaded.{" "}
        <Link href={PASSPORT_HREF} className="underline">
          Back to your passport
        </Link>
      </p>
    );
  }
  return <AvatarPicker saved={avatarOf(full.avatar)} savedName={beeName(full.avatar)} />;
}

export function TeamPanel({ full }: { full: FullHub }) {
  const data = full.team;
  return (
    <>
      <TeamHero />
      {data?.ok ? <TeamHub data={data} /> : (
        <div role="alert" className={styles.empty}>
          <h3>We couldn&apos;t load the teammate finder.</h3>
          <p>Your next collaboration is worth another try.</p>
          <a href="/dashboard/team" className={styles.secondary}>Reload directory</a>
        </div>
      )}
    </>
  );
}
