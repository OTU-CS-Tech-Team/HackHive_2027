import "server-only";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export async function requireTeamAccess(next = "/dashboard/team") {
  const session = await createClient();
  const { data: { user }, error } = await session.auth.getUser();
  if (error || !user) redirect(`/auth/login?next=${encodeURIComponent(next)}`);
  // The database rule behind every team policy: admins and accepted hackers. Accepted
  // judges, mentors and volunteers get the rest of the dashboard, but not the teammate finder.
  const { data: allowed, error: accessError } = await session.rpc("has_hub_access");
  if (accessError) return { ok: false as const };
  if (allowed !== true) redirect("/dashboard?tab=application");
  return { ok: true as const, session, user };
}
