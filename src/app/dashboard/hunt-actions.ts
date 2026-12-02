"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { isHuntOpen } from "@/lib/pirate-map-scene";


export type HuntClaimResult = { ok: true; awarded: number } | { ok: false; message: string };

// Awards the pirate-map hunt's 100 points. The points are added by a database function (see the SQL
// in the chat) so a player can't award themselves arbitrary points, and it only pays out once per account.
export async function claimHuntPoints(): Promise<HuntClaimResult> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return { ok: false, message: "Sign in to claim points." };
  const { data: admin } = await supabase.from("admin_users").select("user_id").eq("user_id", user.id).maybeSingle();
  if (!admin && !isHuntOpen()) return { ok: false, message: "The hunt hasn't opened yet." };
  const { data, error } = await supabase.rpc("award_hunt_points");
  if (error) return { ok: false, message: "Could not award points." };

  revalidatePath("/dashboard");
  return { ok: true, awarded: typeof data === "number" ? data : 0 };
}
