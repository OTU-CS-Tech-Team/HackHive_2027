"use server";

import type { Application } from "@/lib/application/schema";
import { createClient } from "@/lib/supabase/server";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type LoadApplicationResult =
  | { ok: true; application: Application }
  | { ok: false; message: string };

/** Full application for the expandable admin card. RLS (is_admin) guards the row. */
export async function loadAdminApplication(id: string): Promise<LoadApplicationResult> {
  if (typeof id !== "string" || !UUID.test(id)) return { ok: false, message: "Applicant not found." };
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, message: "Admins only." };
  const { data: admin } = await supabase.from("admin_users").select("user_id").eq("user_id", user.id).maybeSingle();
  if (!admin) return { ok: false, message: "Admins only." };

  const { data, error } = await supabase.from("applications").select("*").eq("id", id).maybeSingle();
  if (error) return { ok: false, message: error.message };
  if (!data) return { ok: false, message: "Applicant not found." };
  return { ok: true, application: data as Application };
}
