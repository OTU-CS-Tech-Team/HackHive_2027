"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/admin/require-admin";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** `change` names the row event this caused (see live-refresh.ts); missing when nothing was written. */
export type CheckInResult = { ok: boolean; message: string; already?: boolean; change?: string };

type Session = Awaited<ReturnType<typeof requireAdmin>>;

const nameOf = (app: { first_name: string | null; last_name: string | null; preferred_name: string | null; email: string }) =>
  [app.preferred_name || app.first_name, app.last_name].filter(Boolean).join(" ") || app.email;

// Only accepted hackers who confirmed their RSVP can be checked in. 23505 = they already have a row.
async function checkIn(session: Session, applicationId: string): Promise<CheckInResult> {
  const { data: app, error: lookupError } = await session
    .from("applications")
    .select("first_name, last_name, preferred_name, email, decision, rsvp")
    .eq("id", applicationId)
    .maybeSingle();
  if (lookupError) return { ok: false, message: lookupError.message };
  if (!app) return { ok: false, message: "Applicant not found." };
  const name = nameOf(app);
  if (app.decision !== "accepted") return { ok: false, message: `${name} wasn't accepted, so they can't be checked in.` };
  if (app.rsvp === "declined") return { ok: false, message: `${name} declined their spot, so they can't be checked in.` };
  if (app.rsvp !== "confirmed") return { ok: false, message: `${name} hasn't RSVP'd. Ask them to confirm on their dashboard, then scan their pass.` };

  const { error } = await session.from("attendance").insert({ application_id: applicationId });
  if (error?.code === "23505") return { ok: true, already: true, message: `${name} is already checked in.` };
  if (error) return { ok: false, message: error.message };
  revalidatePath("/admin/attendance");
  return { ok: true, message: `Checked in ${name}.`, change: `INSERT:${applicationId}` };
}

export async function setCheckedIn(applicationId: string, present: boolean): Promise<CheckInResult> {
  const session = await requireAdmin("/admin/attendance");
  if (typeof applicationId !== "string" || !UUID.test(applicationId)) return { ok: false, message: "Applicant not found." };
  if (present) return checkIn(session, applicationId);

  const { error } = await session.from("attendance").delete().eq("application_id", applicationId);
  if (error) return { ok: false, message: error.message };
  revalidatePath("/admin/attendance");
  return { ok: true, message: "Check-in undone.", change: `DELETE:${applicationId}` };
}

/** Pass scan: the dashboard QR holds a short-lived check-in token, not the user id. */
export async function checkInByPass(token: string): Promise<CheckInResult> {
  const session = await requireAdmin("/admin/attendance");
  if (typeof token !== "string" || !UUID.test(token)) return { ok: false, message: "That's not a HackHive pass." };

  const { data: pass, error: passError } = await session.from("checkin_tokens").select("user_id, expires_at").eq("token", token).maybeSingle();
  if (passError) return { ok: false, message: passError.message };
  if (!pass || new Date(pass.expires_at) < new Date()) return { ok: false, message: "Code expired. Ask them to refresh their dashboard." };

  const { data: app, error: appError } = await session.from("applications").select("id").eq("user_id", pass.user_id).maybeSingle();
  if (appError) return { ok: false, message: appError.message };
  if (!app) return { ok: false, message: "No application found for this pass." };
  return checkIn(session, app.id);
}
