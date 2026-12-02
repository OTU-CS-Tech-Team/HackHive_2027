"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import type { ActionResult } from "../actions";
import { ROLE_ADMIN_PATHS, isApplicationRole } from "@/lib/application/role-schema";
import { reconcileDriveCopies, trashDriveCopies } from "@/lib/indemnification/drive-mirror";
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

async function isAdmin() {
  const session = await createClient();
  const {
    data: { user },
  } = await session.auth.getUser();
  if (!user) return false;
  const { data } = await session.from("admin_users").select("user_id").eq("user_id", user.id).maybeSingle();
  return Boolean(data);
}

/**
 * Sets a judge's, mentor's or volunteer's decision right away, or clears it with null.
 * Unlike hackers there are no waves: accepting unlocks their dashboard as soon
 * as it saves. Nobody is emailed.
 */
export async function setRoleDecision(id: string, decision: RoleDecision | null): Promise<ActionResult> {
  if (!(await isAdmin())) return { ok: false, message: "Admins only." };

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

  // Accepted: their indemnification PDF goes into the role's Google Drive folder.
  // Anything else: a copy from an earlier accept goes to the Drive trash. After
  // the response and best effort, so Drive can't change or slow this result.
  after(() => reconcileDriveCopies([{ table: "role_applications", id }]));

  if (isApplicationRole(data.role)) revalidatePath(ROLE_ADMIN_PATHS[data.role]);
  revalidatePath("/admin");
  return { ok: true, message: DONE[decision ?? "cleared"] };
}

/**
 * Permanently deletes judge, mentor or volunteer applications, their signed forms and resumes.
 * Only the application: their account, and any hacker application or other
 * role they applied for, stay. (Deleting a hacker removes the whole account.)
 */
export async function deleteRoleApplications(ids: string[]): Promise<ActionResult> {
  if (!(await isAdmin())) return { ok: false, message: "Admins only." };
  if (!Array.isArray(ids) || !ids.length || !ids.every((id) => typeof id === "string" && UUID.test(id))) {
    return { ok: false, message: "Nothing selected." };
  }

  const service = createServiceClient();
  const { data: rows, error } = await service
    .from("role_applications")
    .delete()
    .in("id", ids)
    .select("email, indemnification_path, resume_path, drive_file_id");
  if (error) {
    console.error("deleteRoleApplications error:", error);
    return { ok: false, message: "Couldn't delete. Try again." };
  }

  revalidatePath("/admin", "layout");
  revalidatePath("/dashboard");
  if (!rows.length) return { ok: false, message: "Those applications no longer exist." };
  // Accepted ones had a copy in Google Drive: trash it, best effort, after the response.
  const driveFiles = rows.map((row) => row.drive_file_id);
  if (driveFiles.some(Boolean)) after(() => trashDriveCopies(driveFiles));

  // Rows first, so a failure here only leaves orphaned files, never a row without its files.
  // Only these exact paths: their hacker resume sits in the same folder and stays.
  const remove = async (bucket: string, paths: (string | null)[]) => {
    const kept = paths.filter((path): path is string => Boolean(path));
    return kept.length ? (await service.storage.from(bucket).remove(kept)).error : null;
  };
  const [formsError, resumesError] = await Promise.all([
    remove("indemnifications", rows.map((row) => row.indemnification_path)),
    remove("resumes", rows.map((row) => row.resume_path)),
  ]);
  const removeError = formsError ?? resumesError;
  const deleted = rows.length === 1 ? `Deleted ${rows[0].email}'s application.` : `Deleted ${rows.length} applications.`;
  if (removeError) {
    console.error("deleteRoleApplications storage error:", removeError);
    return { ok: false, message: `${deleted} Their files couldn't all be removed from Storage.` };
  }
  const missing = ids.length - rows.length;
  return { ok: true, message: missing ? `${deleted} ${missing} had already been deleted.` : deleted };
}
