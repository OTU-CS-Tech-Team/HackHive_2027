"use server";

import { revalidatePath } from "next/cache";
import type { ActionResult } from "../actions";
import { createClient, createServiceClient } from "@/lib/supabase/server";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DECISIONS = ["accepted", "waitlisted", "rejected"] as const;
export type RoleDecision = (typeof DECISIONS)[number];

const DONE: Record<RoleDecision | "cleared", string> = {
  accepted: "Accepted. Their full dashboard is unlocked.",
  waitlisted: "Waitlisted.",
  rejected: "Rejected.",
  cleared: "Decision cleared. They're back to pending.",
};

/**
 * Sets a mentor's or volunteer's decision right away, or clears it with null.
 * Unlike hackers there are no waves: accepting unlocks their dashboard as soon
 * as it saves. Nobody is emailed.
 */
export async function setRoleDecision(id: string, decision: RoleDecision | null): Promise<ActionResult> {
  const session = await createClient();
  const {
    data: { user },
  } = await session.auth.getUser();
  const { data: admin } = user
    ? await session.from("admin_users").select("user_id").eq("user_id", user.id).maybeSingle()
    : { data: null };
  if (!admin) return { ok: false, message: "Admins only." };

  if (typeof id !== "string" || !UUID.test(id)) return { ok: false, message: "Unknown application." };
  if (decision !== null && !DECISIONS.includes(decision)) return { ok: false, message: "Unknown decision." };

  // Users (admins included) can't write role_applications; the service role can,
  // now that we know this is an admin.
  const { data, error } = await createServiceClient()
    .from("role_applications")
    .update({ decision })
    .eq("id", id)
    .select("role")
    .maybeSingle();
  if (error) {
    console.error("setRoleDecision error:", error);
    return { ok: false, message: "That didn't save. Try again." };
  }
  if (!data) return { ok: false, message: "That application no longer exists." };

  revalidatePath(data.role === "mentor" ? "/admin/mentors" : "/admin/volunteers");
  revalidatePath("/admin");
  return { ok: true, message: DONE[decision ?? "cleared"] };
}
