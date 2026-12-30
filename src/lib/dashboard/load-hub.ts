import "server-only";

import { cacheLife } from "next/cache";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getAccess } from "@/lib/dashboard/access";
import { HUNT_OPENS_AT } from "@/lib/pirate-map-scene";
import { createSessionClient } from "@/lib/supabase/server";
import type { Application, GetMyApplicationResult } from "@/lib/application/schema";
import type { RoleApplicationRow } from "@/lib/application/role-schema";
import type { Tab } from "@/lib/dashboard-tabs";
import { loadTeamDirectory } from "@/lib/team/load-directory";

export type ProfileFields = {
  full_name: string | null;
  avatar_url: string | null;
  school: string | null;
  linkedin_url: string | null;
  github_url: string | null;
  instagram_url: string | null;
  looking_for_team: boolean | null;
};

export type EmergencyInfo = {
  contact_name: string | null;
  contact_phone: string | null;
  relationship: string | null;
  medical_notes: string | null;
};

export type PointRow = { id: string; amount: number; reason: string; created_at: string };
export type HardwareItem = { id: string; name: string; description: string | null; stock: number | null; image_url: string | null };
export type ShopItem = { id: string; name: string; description: string | null; cost: number; stock: number | null; image_url: string | null };
export type HuntItem = { id: string; name: string; clue: string | null; points: number };
export type ItemRequestRow = {
  id: string;
  items: unknown;
  created_at: string;
  status: string;
  reviewed_at: string | null;
  admin_note: string | null;
};
export type QueuePosition = { id: string; queue_position: number };
export type PassportEvent = { id: string; title: string; points: number; starts_at: string };
export type PassportBadgeRow = { event_id: string; reason: string };

type TeamResult = Awaited<ReturnType<typeof loadTeamDirectory>>;

export type FullHub = {
  profile: ProfileFields | null;
  avatar: unknown;
  avatarError: boolean;
  hardware: HardwareItem[];
  requests: ItemRequestRow[];
  queuePositions: QueuePosition[];
  hunt: HuntItem[];
  shop: ShopItem[];
  balance: number;
  emergency: EmergencyInfo | null;
  history: PointRow[];
  passportEvents: PassportEvent[];
  passportEarned: PassportBadgeRow[];
  team: TeamResult | null;
  teamDenied: boolean;
};

export type HubSession = {
  user: { id: string; email: string | null };
  isAdmin: boolean;
  allowed: Tab[];
  huntOpensAt: number;
  application: GetMyApplicationResult;
  roleApps: RoleApplicationRow[];
  roleError: boolean;
  header: { full_name: string | null; avatar_url: string | null } | null;
  full: FullHub | null;
};

function applicationResult(
  user: { email?: string | null; email_confirmed_at?: string | null },
  data: Application | null,
  error: { code?: string; message?: string } | null,
): GetMyApplicationResult {
  if (!user.email || !user.email_confirmed_at) {
    return { ok: false, code: "not_verified", error: "Email not verified" };
  }
  if (error) {
    if (error.code === "PGRST116") return { ok: true, application: null };
    console.error("getMyApplication error:", error);
    return { ok: false, code: "server", error: "Failed to fetch application" };
  }
  return { ok: true, application: data };
}

async function loadFull(supabase: SupabaseClient, userId: string): Promise<FullHub> {
  const teamPromise = (async () => {
    const hubAccess = await supabase.rpc("has_hub_access");
    // An RPC failure used to skip the directory and show the error state, with no redirect.
    if (hubAccess.error) return { team: { ok: false as const }, teamDenied: false };
    if (hubAccess.data !== true) return { team: null, teamDenied: true };
    const team = await loadTeamDirectory({ session: supabase, user: { id: userId } });
    return { team, teamDenied: false };
  })();
  const [
    profileResult,
    avatarResult,
    hardwareResult,
    requestsResult,
    queueResult,
    huntResult,
    balanceResult,
    shopResult,
    emergencyResult,
    historyResult,
    eventsResult,
    earnedResult,
    teamResult,
  ] = await Promise.all([
    supabase.from("profiles").select("full_name, avatar_url, school, linkedin_url, github_url, instagram_url, looking_for_team").eq("id", userId).single(),
    supabase.from("profiles").select("avatar").eq("id", userId).maybeSingle(),
    supabase.from("hardware_items").select("id, name, description, stock, image_url").order("sort_order").order("name"),
    supabase.from("item_requests").select("id, items, created_at, status, reviewed_at, admin_note").eq("user_id", userId).order("queue_number"),
    supabase.rpc("my_item_request_positions"),
    supabase.from("scavenger_items").select("id, name, clue, points").order("sort_order").order("name"),
    supabase.from("point_balances").select("balance").eq("user_id", userId).maybeSingle(),
    supabase.from("shop_items").select("id, name, description, cost, stock, image_url").eq("active", true).order("sort_order"),
    supabase.from("emergency_info").select("contact_name, contact_phone, relationship, medical_notes").eq("user_id", userId).maybeSingle(),
    supabase.from("point_transactions").select("id, amount, reason, created_at").eq("user_id", userId).order("created_at", { ascending: false }),
    supabase.from("events").select("id, title, points, starts_at").gt("points", 0).order("starts_at"),
    supabase.from("point_transactions").select("event_id, reason").eq("user_id", userId).not("event_id", "is", null).order("created_at"),
    teamPromise,
  ]);

  return {
    profile: profileResult.error ? null : (profileResult.data as ProfileFields),
    avatar: avatarResult.error ? null : avatarResult.data?.avatar ?? null,
    avatarError: Boolean(avatarResult.error),
    hardware: (hardwareResult.data ?? []) as HardwareItem[],
    requests: (requestsResult.data ?? []) as ItemRequestRow[],
    queuePositions: (queueResult.data ?? []) as QueuePosition[],
    hunt: (huntResult.data ?? []) as HuntItem[],
    shop: (shopResult.data ?? []) as ShopItem[],
    balance: balanceResult.data?.balance ?? 0,
    emergency: emergencyResult.error ? null : (emergencyResult.data as EmergencyInfo | null),
    history: (historyResult.data ?? []) as PointRow[],
    passportEvents: (eventsResult.data ?? []) as PassportEvent[],
    passportEarned: (earnedResult.data ?? []) as PassportBadgeRow[],
    team: teamResult.teamDenied ? null : teamResult.team,
    teamDenied: teamResult.teamDenied,
  };
}

// One session render for every dashboard tab. The client keeps it for the
// cache stale time, so switching tabs does not run auth or these queries again.
// The hunt lock reads the clock outside this cache so the time stays fresh.
export async function loadHub(): Promise<HubSession | null> {
  "use cache: private";
  cacheLife("minutes");

  const supabase = await createSessionClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const [{ admin, allowed }, applicationRow, roleResult, headerResult] = await Promise.all([
    getAccess(supabase, user.id),
    supabase.from("applications").select("*").eq("user_id", user.id).maybeSingle(),
    supabase.from("role_applications").select("*").eq("user_id", user.id).order("submitted_at"),
    supabase.from("profiles").select("full_name, avatar_url").eq("id", user.id).single(),
  ]);

  // Profile is on every full hub; people without one only get the application tab.
  const full = allowed.includes("profile") ? await loadFull(supabase, user.id) : null;
  // The hub is sent to the browser, so leave out what belongs to hidden tabs.
  if (full && !allowed.includes("checkout")) full.hardware = [];
  if (full && !allowed.includes("hunt")) full.hunt = [];

  return {
    user: { id: user.id, email: user.email ?? null },
    isAdmin: Boolean(admin),
    allowed,
    huntOpensAt: HUNT_OPENS_AT.getTime(),
    application: applicationResult(user, (applicationRow.data as Application | null) ?? null, applicationRow.error),
    roleApps: (roleResult.data ?? []) as RoleApplicationRow[],
    roleError: Boolean(roleResult.error),
    header: headerResult.error ? null : headerResult.data,
    full,
  };
}
