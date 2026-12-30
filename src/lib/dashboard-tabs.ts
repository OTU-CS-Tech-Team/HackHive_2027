// Dashboard navigation: sidebar ?tab= keys and the Profile section's nested view.

export const TABS = {
  schedule: "Schedule",
  application: "Application",
  team: "Looking for group",
  checkout: "Hardware checkout",
  hunt: "Scavenger hunt",
  shop: "Points shop",
  bee: "Your bee",
  // Last sidebar item: Profile hosts HackHive Badge + Personal info as nested views.
  profile: "Profile",
} as const;

export type Tab = keyof typeof TABS;

/**
 * Tabs only admins can see for now. Hardware checkout and the scavenger hunt open
 * closer to the hackathon: remove a key here to show that tab to confirmed hackers.
 */
export const ADMIN_ONLY_TABS: readonly Tab[] = ["checkout", "hunt"];

/** Every tab for admins; for confirmed hackers, every tab that has opened. */
export function hubTabs(isAdmin: boolean): Tab[] {
  const tabs = Object.keys(TABS) as Tab[];
  return isAdmin ? tabs : tabs.filter((tab) => !ADMIN_ONLY_TABS.includes(tab));
}

export const PROFILE_VIEWS = {
  info: "Personal info",
  passport: "HackHive Badge",
} as const;

export type ProfileView = keyof typeof PROFILE_VIEWS;

/** Default Profile landing: Personal info — sidebar says "Profile", and that was the old page. */
export const DEFAULT_PROFILE_VIEW: ProfileView = "info";

export function isTab(value: string): value is Tab {
  return Object.hasOwn(TABS, value);
}

export function isProfileView(value: string | null | undefined): value is ProfileView {
  return value === "info" || value === "passport";
}

export function parseProfileView(value: string | string[] | undefined): ProfileView {
  const raw = typeof value === "string" ? value : undefined;
  return isProfileView(raw) ? raw : DEFAULT_PROFILE_VIEW;
}

/** Canonical Profile URL. Old `?tab=passport` should redirect here with view=passport. */
export function profileHref(view: ProfileView = DEFAULT_PROFILE_VIEW, opts?: { preview?: boolean }) {
  const params = new URLSearchParams({ tab: "profile" });
  if (view !== DEFAULT_PROFILE_VIEW) params.set("view", view);
  if (opts?.preview) params.set("preview", "hacker");
  return `/dashboard?${params.toString()}`;
}

export const PASSPORT_HREF = profileHref("passport");
