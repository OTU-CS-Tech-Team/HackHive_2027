"use client";

import dynamic from "next/dynamic";
import {
  useEffect,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import Link from "next/link";
import { Hexagon } from "lucide-react";
import { AvatarUpload } from "@/components/AvatarUpload";
import { BackgroundToggle } from "@/components/dashboard/BackgroundToggle";
import { DashboardBackgroundSelection } from "@/components/dashboard/DashboardBackgroundManager";
import { DashboardSidebar } from "@/components/dashboard/DashboardSidebar";
import { HackerPreviewBar } from "@/components/dashboard/HackerPreviewBar";
import { HuntLocked } from "@/components/dashboard/HuntLocked";
import { ProfileNav } from "@/components/dashboard/ProfileNav";
import { hubTabs, isTab, parseProfileView, profileHref, type ProfileView, type Tab } from "@/components/dashboard/tabs";
import { huntIsLocked } from "@/lib/dashboard/hunt-lock";
import type { HubSession } from "@/lib/dashboard/load-hub";
import { sunflowerBridge } from "@/lib/sunflowerBridge";
import beeStyles from "@/app/dashboard/avatar/avatar.module.css";
import teamStyles from "@/app/dashboard/team/team.module.css";
import { ShopLayout } from "@/app/dashboard/ShopLayout";

// Code-split the ~2k-line canvas scene so other tabs don't pay for it up front.
const PirateMapHunt = dynamic(
  () => import("@/components/dashboard/PirateMapHunt").then((mod) => mod.PirateMapHunt),
  { ssr: false },
);

type Surface = "dashboard" | "team" | "profile";

type DashView = {
  surface: Surface;
  tab: Tab;
  profileView: ProfileView;
  preview: boolean;
};

type Hub = HubSession;

function useHuntLocked(opensAt: number, effectiveAdmin: boolean) {
  return useSyncExternalStore(
    (notify) => {
      const id = window.setInterval(notify, 1000);
      return () => window.clearInterval(id);
    },
    () => huntIsLocked(opensAt, Date.now(), effectiveAdmin),
    // SSR/hydration: lock non-admins so the interactive map never paints before the client clock.
    () => huntIsLocked(opensAt, 0, effectiveAdmin),
  );
}

const FRAMED: Tab[] = ["schedule", "application", "checkout", "shop", "hunt"];

function viewFromPath(path: string): DashView {
  const url = new URL(path, "http://dashboard.local");
  const preview = url.searchParams.get("preview") === "hacker";
  if (url.pathname.startsWith("/dashboard/team/profile")) {
    return { surface: "profile", tab: "team", profileView: "info", preview };
  }
  if (url.pathname === "/dashboard/team") return { surface: "team", tab: "team", profileView: "info", preview };
  const wanted = url.searchParams.get("tab");
  if (wanted === "passport") return { surface: "dashboard", tab: "profile", profileView: "passport", preview };
  const tab = wanted && isTab(wanted) ? wanted : "schedule";
  const profileView = tab === "profile" ? parseProfileView(url.searchParams.get("view") ?? undefined) : "info";
  return { surface: "dashboard", tab, profileView, preview };
}

function sameView(a: DashView, b: DashView) {
  return a.surface === b.surface && a.tab === b.tab && a.profileView === b.profileView && a.preview === b.preview;
}

function hrefFor(url: URL) {
  if (url.pathname === "/dashboard" && url.searchParams.get("tab") === "passport") {
    return profileHref("passport", { preview: url.searchParams.get("preview") === "hacker" });
  }
  return url.pathname + url.search;
}

export function DashboardFrame({
  hub,
  initialPath,
  schedule,
  application,
  passport,
  checkout,
  hunt,
  profile,
  bee,
  team,
  children,
}: {
  hub: Hub;
  initialPath: string;
  schedule: ReactNode;
  application: ReactNode;
  passport: ReactNode;
  checkout: ReactNode;
  hunt: ReactNode;
  profile: ReactNode;
  bee: ReactNode;
  team: ReactNode;
  children: ReactNode;
}) {
  const [view, setView] = useState(() => viewFromPath(initialPath));
  const [trackedPath, setTrackedPath] = useState(initialPath);
  if (trackedPath !== initialPath) {
    setTrackedPath(initialPath);
    setView(viewFromPath(initialPath));
  }

  const teamDenied = hub.full?.teamDenied === true;
  const previewing = view.preview && hub.isAdmin;
  // "View as hacker" shows the tabs hackers get, not the admin's.
  const allowed = previewing ? hubTabs(false) : hub.allowed;
  const gated = gateView(view, allowed, teamDenied);
  const effectiveAdmin = hub.isAdmin && !previewing;
  const sunflowerPhase = useSyncExternalStore(
    sunflowerBridge.subscribe,
    sunflowerBridge.getPhase,
    sunflowerBridge.getServerPhase,
  );
  const passportNavVisible =
    sunflowerPhase === "off" || sunflowerPhase === "loading" || sunflowerPhase === "idle";
  const beeTheme = gated.surface === "dashboard" && gated.tab === "bee";
  const framed = gated.surface === "dashboard" && FRAMED.includes(gated.tab);
  const splitPanels = gated.tab === "shop"; // the shop draws its own panels
  const huntLocked = useHuntLocked(hub.huntOpensAt, effectiveAdmin);
  const huntTabActive = gated.surface === "dashboard" && gated.tab === "hunt";
  // Keep the pirate map mounted after the first unlocked visit so later tab
  // switches only toggle visibility instead of rebuilding the canvas scene.
  const [keepPirateMap, setKeepPirateMap] = useState(false);
  if (huntLocked) {
    if (keepPirateMap) setKeepPirateMap(false);
  } else if (huntTabActive && !keepPirateMap) {
    setKeepPirateMap(true);
  }
  const requestKey = `${gated.surface}|${gated.tab}|${gated.profileView}|${gated.preview ? "hacker" : ""}`;
  const active: Tab = gated.surface === "dashboard" ? gated.tab : "team";
  const backgroundTab: string =
    gated.surface === "profile"
      ? "profile"
      : gated.surface === "dashboard" && gated.tab === "profile"
        ? "profile"
        : active;

  // Prefetch the canvas module once the hunt is open so the first visit is cheaper.
  useEffect(() => {
    if (huntLocked) return;
    void import("@/components/dashboard/PirateMapHunt");
  }, [huntLocked]);

  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const anchor = (event.target as Element | null)?.closest?.("a[href]");
      if (!(anchor instanceof HTMLAnchorElement)) return;
      if (anchor.target && anchor.target !== "_self") return;
      const url = new URL(anchor.href, window.location.href);
      if (url.origin !== window.location.origin) return;
      if (url.pathname !== "/dashboard" && !url.pathname.startsWith("/dashboard/")) return;
      // Soft-nav ignores Next's router. /dashboard/team must not keep a leftover
      // dashboard `tab=` (e.g. schedule) or the hub's useSearchParams stays stale.
      let href = hrefFor(url);
      if (url.pathname === "/dashboard/team") {
        const clean = new URL(href, "http://dashboard.local");
        clean.searchParams.delete("tab");
        href = clean.pathname + clean.search;
      }
      const next = viewFromPath(href);
      setView((current) => (sameView(current, next) ? current : next));
      // The teammate profile editor is a real route. Every other dashboard URL
      // only chooses a panel that is already on the page, so skip the server
      // navigation that would otherwise show the loading fallback.
      if (url.pathname === "/dashboard" || url.pathname === "/dashboard/team") {
        event.preventDefault();
        event.stopPropagation();
        if (href !== window.location.pathname + window.location.search) {
          window.history.pushState({ __NA: true }, "", href);
        }
      }
    };
    const onPop = () => setView(viewFromPath(window.location.pathname + window.location.search));
    // Capture runs before Next's link handler, so the click never starts a server navigation.
    document.addEventListener("click", onClick, true);
    window.addEventListener("popstate", onPop);
    return () => {
      document.removeEventListener("click", onClick, true);
      window.removeEventListener("popstate", onPop);
    };
  }, []);

  useEffect(() => {
    let desired: string | null = null;
    if (view.surface === "dashboard" && view.tab === "team" && hub.allowed.includes("team") && !teamDenied) {
      const params = new URLSearchParams(window.location.search);
      params.delete("tab");
      const query = params.toString();
      desired = "/dashboard/team" + (query ? `?${query}` : "");
    } else if ((view.surface === "team" || view.surface === "profile") && !hub.allowed.includes("team")) desired = "/dashboard";
    else if (view.surface === "team" && teamDenied) desired = "/dashboard?tab=application";
    if (!desired || desired === window.location.pathname + window.location.search) return;
    window.history.replaceState({ __NA: true }, "", desired);
  }, [hub.allowed, teamDenied, view.surface, view.tab]);

  const sidebar = <DashboardSidebar allowed={allowed} active={active} />;
  const toggle = framed || gated.surface === "team" || gated.surface === "profile" ? <BackgroundToggle key={`${gated.surface}:${active}`} /> : null;
  const selection = (
    <DashboardBackgroundSelection
      tab={backgroundTab}
      surface={gated.surface}
      requestKey={requestKey}
      zoomEnabled={gated.surface === "dashboard" && gated.tab === "profile" && gated.profileView === "passport"}
    />
  );

  if (gated.surface === "team") {
    return (
      <div className="pt-24 md:grid md:grid-cols-[17rem_minmax(0,1fr)]">
        {selection}
        {toggle}
        {sidebar}
        <div data-panel className="mx-4 mt-6 max-w-6xl overflow-hidden rounded-2xl bg-white/75 shadow-lg backdrop-blur-sm md:mx-auto md:mt-0 md:w-full">
          <main data-panel className={`${teamStyles.page} min-w-0`}>
            <div className={teamStyles.container}>{team}</div>
          </main>
        </div>
      </div>
    );
  }

  if (gated.surface === "profile") {
    return (
      <div className="pt-24 md:grid md:grid-cols-[17rem_minmax(0,1fr)]">
        {selection}
        {toggle}
        {sidebar}
        <div data-panel className="mx-4 mt-6 overflow-clip rounded-2xl bg-white/80 shadow-lg backdrop-blur-sm md:mx-8 md:mt-0">
          <main data-panel className={`${teamStyles.page} min-w-0`}>
            <div className={teamStyles.container}>{children}</div>
          </main>
        </div>
      </div>
    );
  }

  const isPassportView = gated.surface === "dashboard" && gated.tab === "profile" && gated.profileView === "passport";
  const isProfileInfoView = gated.surface === "dashboard" && gated.tab === "profile" && gated.profileView === "info";
  const dashboardHeader = (
    <header
      className={`flex flex-wrap items-center gap-3 ${
        splitPanels
          ? "mb-3 border-b border-neutral-200 pb-3"
          : `${isPassportView ? "border-b-0 pb-0" : "mb-6 border-b border-neutral-200 pb-4"} ${beeTheme ? "border-white/15 text-white" : ""}`
      }`}
    >
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <div className="ml-[8px]">
          <AvatarUpload avatarUrl={hub.header?.avatar_url ?? null} />
        </div>
        <h1 className="truncate text-xl font-bold">Hey {hub.header?.full_name ?? "hacker"}</h1>
      </div>
      <div className="mr-[8px] ml-auto flex flex-wrap items-center justify-end gap-3">
        {hub.allowed.includes("profile") && gated.tab !== "profile" && (
          <Link
            href={profileHref("passport", { preview: previewing })}
            prefetch={false}
            aria-current={gated.profileView === "passport" ? "page" : undefined}
            className={`flex items-center gap-2 rounded-lg border px-3 py-2 font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-600 ${
              gated.profileView === "passport"
                ? "border-amber-300 bg-amber-50 text-amber-900"
                : "border-neutral-200 text-neutral-550 hover:bg-neutral-100 hover:text-neutral-900"
            }`}
          >
            <Hexagon
              className={`size-5 shrink-0 ${gated.profileView === "passport" ? "text-amber-600" : "text-neutral-500"}`}
              aria-hidden
            />
            HackHive Badge
          </Link>
        )}
        {hub.isAdmin && !previewing && (
          <Link
            href={
              gated.tab === "profile"
                ? profileHref(gated.profileView, { preview: true })
                : `/dashboard?tab=${gated.tab}&preview=hacker`
            }
            prefetch={false}
            aria-pressed={false}
            className="rounded border border-neutral-300 px-3 py-2 text-sm font-medium whitespace-nowrap text-neutral-550 transition-colors hover:bg-neutral-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-600"
          >
            View as hacker
          </Link>
        )}
        {effectiveAdmin && (
          <Link
            href="/admin"
            className="rounded border px-4 py-2 transition-colors hover:border-neutral-900 hover:bg-neutral-900 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-600"
          >
            Admin
          </Link>
        )}
      </div>
    </header>
  );

  return (
    <main className={`pt-24 pb-16 md:grid md:grid-cols-[17rem_minmax(0,1fr)] ${beeTheme ? `${beeStyles.page} relative z-10` : ""}`}>
      {selection}
      {toggle}
      {sidebar}
      {/* Lifted out of the tab switch so the scene survives leaving Hunt. */}
      {keepPirateMap && !huntLocked && <PirateMapHunt active={huntTabActive} />}
      <div
        {...(!splitPanels ? { "data-panel": true } : {})}
        className={`relative z-10 mx-4 mt-6 min-w-0 md:mx-auto md:mt-0 md:w-full md:max-w-6xl md:px-8 ${framed && !splitPanels ? "rounded-2xl bg-white/75 py-4 shadow-lg backdrop-blur-sm" : ""}`}
      >
        {previewing && <HackerPreviewBar exitHref="/dashboard?tab=schedule" />}
        {isPassportView ? (
          <div className={`relative z-20 ${previewing ? "mt-3" : "md:-mt-16"} mb-4 max-w-full rounded-[2rem] border border-white/35 bg-white/55 px-4 py-3 shadow-lg backdrop-blur-xl`}>
            {dashboardHeader}
          </div>
        ) : isProfileInfoView ? (
          <div className="relative z-20 mb-4 max-w-full rounded-2xl border border-white/60 bg-white/55 px-4 py-3 shadow-lg backdrop-blur-sm">
            {dashboardHeader}
            
              <h2 className="mb-1 text-2xl font-bold">Profile</h2>
              <p className="mb-4 text-sm text-neutral-600">{hub.user.email}</p>
            
          </div>
        ) : (
          !splitPanels && dashboardHeader
        )}
        {gated.tab === "shop" && hub.full ? (
          <ShopLayout points={hub.full.balance} shop={hub.full.shop} lead={dashboardHeader} />
        ) : (
          <DashboardPanel
            tab={gated.tab}
            profileView={gated.profileView}
            previewing={previewing}
            huntLocked={huntLocked}
            huntOpensAt={hub.huntOpensAt}
            schedule={schedule}
            application={application}
            passport={passport}
            checkout={checkout}
            hunt={hunt}
            profile={profile}
            bee={bee}
            passportNavVisible={passportNavVisible}
          />
        )}
      </div>
    </main>
  );
}

function gateView(view: DashView, allowed: Tab[], teamDenied: boolean): DashView {
  if ((view.surface === "team" || view.surface === "profile") && !allowed.includes("team")) {
    return { surface: "dashboard", tab: allowed[0], profileView: "info", preview: view.preview };
  }
  if (view.surface === "team" && teamDenied) return { surface: "dashboard", tab: "application", profileView: "info", preview: view.preview };
  if (view.surface === "dashboard" && view.tab === "team" && allowed.includes("team") && !teamDenied) {
    return { surface: "team", tab: "team", profileView: "info", preview: view.preview };
  }
  if (view.surface === "dashboard" && !allowed.includes(view.tab)) return { ...view, tab: allowed[0] };
  return view;
}

function DashboardPanel({
  tab,
  profileView,
  previewing,
  huntLocked,
  huntOpensAt,
  schedule,
  application,
  passport,
  checkout,
  hunt,
  profile,
  bee,
  passportNavVisible,
}: {
  tab: Tab;
  profileView: ProfileView;
  previewing: boolean;
  huntLocked: boolean;
  huntOpensAt: number;
  schedule: ReactNode;
  application: ReactNode;
  passport: ReactNode;
  checkout: ReactNode;
  hunt: ReactNode;
  profile: ReactNode;
  bee: ReactNode;
  passportNavVisible: boolean;
}) {
  switch (tab) {
    case "schedule":
      return schedule;
    case "application":
      return application;
    case "team":
    case "shop":
      return null;
    case "checkout":
      return checkout;
    case "hunt":
      return (
        <>
          {/* Pirate map is hosted by DashboardFrame so it stays warm across tab switches. */}
          {hunt}
          {huntLocked && <HuntLocked opensAt={huntOpensAt} />}
        </>
      );
    case "profile":
      if (profileView === "passport") {
        return (
          <>
            {passportNavVisible && <ProfileNav active={profileView} previewingHacker={previewing} />}
            {passport}
          </>
        );
      }
      return (
        <section>
          <ProfileNav active={profileView} previewingHacker={previewing} />
          {profile}
        </section>
      );
    case "bee":
      return bee;
    default: {
      const leftover: never = tab;
      return leftover;
    }
  }
}