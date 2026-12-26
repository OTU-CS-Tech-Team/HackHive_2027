import "server-only";
import { cacheLife } from "next/cache";
import { createClient, createSessionClient } from "@/lib/supabase/server";
import { TABS, type Tab } from "@/components/dashboard/tabs";

export type DashboardAccess = {
  userId: string;
  email: string | undefined;
  fullName: string | null;
  avatarUrl: string | null;
  isAdmin: boolean;
  /** Accepted and RSVP'd yes. */
  accepted: boolean;
  allowed: Tab[];
};

type Supabase = Awaited<ReturnType<typeof createClient>>;

/**
 * Accepted hackers get the hub once they've RSVP'd yes; until then (and after
 * declining) only their application. Same rule as is_accepted() in SQL.
 */
export const isConfirmedHacker = (application: { decision: string | null; rsvp?: string | null } | null | undefined) =>
  application?.decision === "accepted" && application.rsvp === "confirmed";

/** Same access rule as the dashboard shell: admins and confirmed hackers get every tab. */
export async function getAccess(supabase: Supabase, userId: string) {
  const [{ data: admin }, { data: application }] = await Promise.all([
    supabase.from("admin_users").select("user_id").eq("user_id", userId).maybeSingle(),
    supabase.from("applications").select("decision, rsvp").eq("user_id", userId).maybeSingle(),
  ]);
  const allowed =
    admin || isConfirmedHacker(application)
      ? (Object.keys(TABS) as Tab[])
      : (["application"] as Tab[]);
  return { admin, allowed };
}

/**
 * Session + hub access for the dashboard shell.
 * Private-cached so `?tab=` navigations reuse the shell instead of re-hitting Auth
 * and the access queries on every sidebar click (Next.js `use cache: private`).
 */
export async function getDashboardAccess(): Promise<DashboardAccess | null> {
  "use cache: private";
  cacheLife({ stale: 60, revalidate: 60, expire: 300 });

  const supabase = await createSessionClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const [{ data: profile }, { data: admin }, { data: application }] = await Promise.all([
    supabase.from("profiles").select("full_name, avatar_url").eq("id", user.id).single(),
    supabase.from("admin_users").select("user_id").eq("user_id", user.id).maybeSingle(),
    supabase.from("applications").select("decision, rsvp").eq("user_id", user.id).maybeSingle(),
  ]);

  const isAdmin = Boolean(admin);
  const accepted = isConfirmedHacker(application);
  // Same rule as getAccess: confirmed hackers and admins get the whole hub.
  const allowed =
    isAdmin || accepted ? (Object.keys(TABS) as Tab[]) : (["application"] as Tab[]);

  return {
    userId: user.id,
    email: user.email,
    fullName: profile?.full_name ?? null,
    avatarUrl: profile?.avatar_url ?? null,
    isAdmin,
    accepted,
    allowed,
  };
}
