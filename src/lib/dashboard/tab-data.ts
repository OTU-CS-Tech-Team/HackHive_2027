import "server-only";
import { cacheLife } from "next/cache";
import { createSessionClient } from "@/lib/supabase/server";
import type { RoleApplicationRow } from "@/lib/application/role-schema";
import type { Application } from "@/lib/application/schema";

/**
 * Per-tab reads for the dashboard. Private-cached so Partial Prefetching can
 * resolve `?tab=` content ahead of the click without re-authing via connection().
 */

export async function loadApplicationTab(userId: string) {
  "use cache: private";
  cacheLife({ stale: 60, revalidate: 60, expire: 300 });

  const supabase = await createSessionClient();
  const [hackerResult, roleResult] = await Promise.all([
    supabase.from("applications").select("*").eq("user_id", userId).maybeSingle(),
    supabase.from("role_applications").select("*").eq("user_id", userId).order("submitted_at"),
  ]);

  return {
    hacker: (hackerResult.data as Application | null) ?? null,
    hackerError: hackerResult.error && hackerResult.error.code !== "PGRST116" ? hackerResult.error.message : null,
    roleApps: (roleResult.data ?? []) as RoleApplicationRow[],
    roleError: roleResult.error?.message ?? null,
  };
}

export async function loadCheckoutTab(userId: string) {
  "use cache: private";
  cacheLife({ stale: 30, revalidate: 30, expire: 300 });

  const supabase = await createSessionClient();
  const [{ data: hardware }, { data: requests }, { data: queuePositions }] = await Promise.all([
    supabase.from("hardware_items").select("*").order("sort_order").order("name"),
    supabase
      .from("item_requests")
      .select("id, items, created_at, status, reviewed_at, admin_note")
      .eq("user_id", userId)
      .order("queue_number"),
    supabase.rpc("my_item_request_positions"),
  ]);

  return {
    hardware: hardware ?? [],
    requests: requests ?? [],
    queuePositions: (queuePositions ?? []) as { id: string; queue_position: number }[],
  };
}

export async function loadHuntTab() {
  "use cache: private";
  cacheLife({ stale: 60, revalidate: 60, expire: 300 });

  const supabase = await createSessionClient();
  const { data: hunt } = await supabase.from("scavenger_items").select("*").order("sort_order").order("name");
  return hunt ?? [];
}

export async function loadShopTab(userId: string) {
  "use cache: private";
  cacheLife({ stale: 30, revalidate: 30, expire: 300 });

  const supabase = await createSessionClient();
  const [{ data: balance }, { data: shop }] = await Promise.all([
    supabase.from("point_balances").select("balance").eq("user_id", userId).maybeSingle(),
    supabase.from("shop_items").select("*").eq("active", true).order("sort_order"),
  ]);

  return { points: balance?.balance ?? 0, shop: shop ?? [] };
}

export async function loadProfileTab(userId: string) {
  "use cache: private";
  cacheLife({ stale: 30, revalidate: 30, expire: 300 });

  const supabase = await createSessionClient();
  const [{ data: profile }, { data: emergency }, { data: balance }, { data: history }] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", userId).single(),
    supabase.from("emergency_info").select("*").eq("user_id", userId).maybeSingle(),
    supabase.from("point_balances").select("balance").eq("user_id", userId).maybeSingle(),
    supabase
      .from("point_transactions")
      .select("id, amount, reason, created_at")
      .eq("user_id", userId)
      .order("created_at", { ascending: false }),
  ]);

  return { profile, emergency, balance, history: history ?? [] };
}

export async function loadBeeTab(userId: string) {
  "use cache: private";
  cacheLife({ stale: 60, revalidate: 60, expire: 300 });

  const supabase = await createSessionClient();
  const { data, error } = await supabase.from("profiles").select("avatar").eq("id", userId).maybeSingle();
  return { data, error: error?.message ?? null };
}

export async function loadPassportTab(userId: string) {
  "use cache: private";
  cacheLife({ stale: 30, revalidate: 30, expire: 300 });

  const supabase = await createSessionClient();
  const [{ data: balance }, { data: earned }, { data: events }, { data: bee }] = await Promise.all([
    supabase.from("point_balances").select("balance").eq("user_id", userId).maybeSingle(),
    supabase
      .from("point_transactions")
      .select("event_id, reason")
      .eq("user_id", userId)
      .not("event_id", "is", null)
      .order("created_at"),
    supabase.from("events").select("id, title, points, starts_at").gt("points", 0).order("starts_at"),
    supabase.from("profiles").select("avatar").eq("id", userId).maybeSingle(),
  ]);

  return { balance, earned: earned ?? [], events: events ?? [], bee };
}
