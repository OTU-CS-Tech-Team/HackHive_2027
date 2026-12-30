import { headers } from "next/headers";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { DashboardFrame } from "@/components/dashboard/DashboardFrame";
import { getEventCategories, getEvents, type EventCategory, type HackEvent } from "@/lib/content";
import { loadHub } from "@/lib/dashboard/load-hub";
import { profileHref } from "@/lib/dashboard-tabs";
import {
  ApplicationPanel,
  BeePanel,
  CheckoutPanel,
  HuntPanel,
  PassportPanel,
  ProfilePanel,
  ScheduleError,
  SchedulePanel,
  ShopPanel,
  TeamPanel,
} from "./panels";

function safeNext(path: string | null) {
  if (!path || !path.startsWith("/") || path.startsWith("//") || path.includes("\\")) return "/dashboard";
  return path;
}

function canonicalPassport(path: string) {
  const url = new URL(path, "http://dashboard.local");
  if (url.pathname !== "/dashboard" || url.searchParams.get("tab") !== "passport") return null;
  return profileHref("passport", { preview: url.searchParams.get("preview") === "hacker" });
}

function isTeamPath(path: string) {
  const pathname = path.split("?")[0];
  return pathname === "/dashboard/team" || pathname.startsWith("/dashboard/team/");
}

export async function DashboardShell({ children }: { children: ReactNode }) {
  const schedulePromise = Promise.all([getEvents(), getEventCategories()]);
  const hubPromise = loadHub();
  const path = safeNext((await headers()).get("x-hackhive-path"));
  const loaded = await hubPromise;
  if (!loaded) redirect(`/auth/login?next=${encodeURIComponent(canonicalPassport(path) ?? path)}`);

  const passport = canonicalPassport(path);
  if (passport) redirect(passport);
  if (isTeamPath(path) && !loaded.allowed.includes("team")) redirect("/dashboard");
  if (isTeamPath(path) && loaded.full?.teamDenied) redirect("/dashboard?tab=application");

  const hub = loaded;

  let events: HackEvent[] | null = null;
  let categories: EventCategory[] | null = null;
  let scheduleFailed = false;
  if (hub.allowed.includes("schedule")) {
    try {
      [events, categories] = await schedulePromise;
    } catch (error) {
      console.error("dashboard schedule:", error);
      scheduleFailed = true;
    }
  } else {
    void schedulePromise.catch(() => undefined);
  }
  const schedule = events && categories ? <SchedulePanel events={events} categories={categories} /> : scheduleFailed ? <ScheduleError /> : null;

  const full = hub.full;
  return (
    <DashboardFrame
      hub={hub}
      schedule={schedule}
      application={<ApplicationPanel hub={hub} />}
      passport={full ? <PassportPanel hub={hub} /> : null}
      checkout={full && hub.allowed.includes("checkout") ? <CheckoutPanel full={full} /> : null}
      hunt={full && hub.allowed.includes("hunt") ? <HuntPanel full={full} /> : null}
      shop={full ? <ShopPanel full={full} /> : null}
      profile={full ? <ProfilePanel hub={hub} /> : null}
      bee={full ? <BeePanel full={full} /> : null}
      team={full && !full.teamDenied ? <TeamPanel full={full} /> : null}
      initialPath={path}
    >
      {children}
    </DashboardFrame>
  );
}
