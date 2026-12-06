"use server";

import QRCode from "qrcode";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { beeRecord } from "@/lib/avatar";
import { PASSPORT_HREF } from "@/lib/dashboard-tabs";
import { createClient } from "@/lib/supabase/server";
import { parseSlackProfileUrl } from "@/lib/team/profiles";
import { LISTING_COLUMNS, teammateListingIssue } from "@/lib/team/listing";

// The page hides these tabs, but actions can be called directly, so check here too.
async function requireHubUser() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Not signed in");
  // Accepted hackers, judges, mentors and volunteers (and admins), the same rule as the dashboard's tabs.
  const { data: hasDashboardAccess } = await supabase.rpc("has_dashboard_access");
  if (!hasDashboardAccess) throw new Error("Only accepted applicants can do this");
  return { supabase, user };
}

// Mints a fresh 5-minute token and wipes the old one, so only one QR per
// hacker works at a time and a shared screenshot goes stale fast.
export async function mintCheckinToken() {
  const { supabase, user } = await requireHubUser();
  await supabase.from("checkin_tokens").delete().eq("user_id", user.id);
  const { data, error } = await supabase
    .from("checkin_tokens")
    .insert({ user_id: user.id })
    .select("token")
    .single();
  if (error || !data) throw new Error(error?.message ?? "Could not create a check-in code");
  return QRCode.toDataURL(data.token, { width: 240, margin: 1 });
}

const text = (formData: FormData, key: string) => String(formData.get(key) ?? "").trim() || null;

// Social links render as hrefs for other hackers (teammate finder), so only
// allow real web URLs — no javascript: links.
function webUrl(formData: FormData, key: string) {
  const value = text(formData, key);
  if (value && !/^https?:\/\/[^\s]+$/i.test(value)) throw new Error(`${key.replace("_url", "")} link must start with https://`);
  return value;
}

export async function saveProfile(formData: FormData) {
  const { supabase, user } = await requireHubUser();
  try {
    // Listing yourself is part of the teammate finder: accepted hackers (and admins) only.
    // Judges, mentors and volunteers don't see the checkbox; a stray "on" from them is dropped.
    const wantsListing = formData.get("looking_for_team") === "on";
    const lookingForTeam = wantsListing && (await supabase.rpc("has_hub_access")).data === true;
    if (lookingForTeam) {
      const { data: current, error } = await supabase.from("profiles").select(LISTING_COLUMNS).eq("id", user.id).maybeSingle();
      if (error || !current) return "Your teammate profile could not be checked. Try again later.";
      const issue = teammateListingIssue({ ...current, full_name: text(formData, "full_name"),
        ...(formData.has("slack_url") ? { slack_url: parseSlackProfileUrl(String(formData.get("slack_url") ?? "")) } : {}),
      });
      if (issue) return `${issue} Open Edit your teammate profile to finish your card.`;
    }
    const { error } = await supabase
      .from("profiles")
      .update({
        full_name: text(formData, "full_name"),
        school: text(formData, "school"),
        linkedin_url: webUrl(formData, "linkedin_url"),
        github_url: webUrl(formData, "github_url"),
        instagram_url: webUrl(formData, "instagram_url"),
        ...(formData.has("slack_url") ? { slack_url: parseSlackProfileUrl(String(formData.get("slack_url") ?? "")) } : {}),
        looking_for_team: lookingForTeam,
      })
      .eq("id", user.id);
    if (error) return error.message;
  } catch (error) {
    return error instanceof Error ? error.message : "Could not save";
  }
  revalidatePath("/dashboard");
  revalidatePath("/dashboard/team");
  return "Saved.";
}

export async function saveEmergencyInfo(formData: FormData) {
  const { supabase, user } = await requireHubUser();
  const contact_name = text(formData, "contact_name");
  const contact_phone = text(formData, "contact_phone");
  if (!contact_name || !contact_phone) return "Contact name and phone are required.";

  const { error } = await supabase.from("emergency_info").upsert({
    user_id: user.id,
    contact_name,
    contact_phone,
    relationship: text(formData, "relationship"),
    medical_notes: text(formData, "medical_notes"),
  });
  if (error) return error.message;
  revalidatePath("/dashboard");
  return "Saved.";
}

// Returns a message on failure; on success it goes back to the passport.
export async function saveAvatar(avatar: unknown, name: unknown) {
  const { supabase, user } = await requireHubUser();
  const valid = beeRecord(avatar, name);
  if (!valid) return "Something on your bee isn't in the wardrobe. Reload and try again.";
  const { error } = await supabase.from("profiles").update({ avatar: valid }).eq("id", user.id);
  if (error) return "Your avatar couldn't be saved. Try again.";
  revalidatePath("/dashboard");
  redirect(PASSPORT_HREF);
}

// The registration form's bee step: any signed-in account, accepted or not,
// like the photo below. True once saved; never throws, so the bee can't get in
// the way of an application.
export async function saveBee(avatar: unknown, name: unknown) {
  try {
    const bee = beeRecord(avatar, name);
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!bee || !user) return false;
    const { error } = await supabase.from("profiles").update({ avatar: bee }).eq("id", user.id);
    return !error;
  } catch {
    return false;
  }
}

// The browser uploads to Storage itself (RLS keeps hackers in their own
// folder); this just records the URL, and only if it's in that folder of our
// own Storage. Any signed-in account can set a photo, accepted or not.
export async function saveAvatarUrl(avatarUrl: string) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Not signed in");
  if (!avatarUrl.startsWith(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/avatars/${user.id}/`)) {
    throw new Error("That image does not belong to your account.");
  }
  const { error } = await supabase.from("profiles").update({ avatar_url: avatarUrl }).eq("id", user.id);
  if (error) throw new Error(error.message);
  revalidatePath("/dashboard");
  revalidatePath("/dashboard/team");
  revalidatePath("/apply");
}
