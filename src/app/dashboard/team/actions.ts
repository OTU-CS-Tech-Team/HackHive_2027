"use server";

import { revalidatePath } from 'next/cache';
import { requireTeamAccess } from '@/lib/team/access';
import { profileInput, teammateProfileSchema, recruitingInput, recruitingTeamSchema, uuid } from '@/lib/team/schema';
import { safeWebUrl, type ListingField } from '@/lib/team/profiles';
import { LISTING_COLUMNS, missingListingFields, teammateListingIssue } from '@/lib/team/listing';

export type TeamActionResult = { ok: boolean; message: string; missing?: ListingField[] };
export type ProfileSaveResult = TeamActionResult & { listed?: boolean };
function done(message: string): TeamActionResult {
  revalidatePath('/dashboard/team'); revalidatePath('/dashboard/team/profile'); revalidatePath('/dashboard');
  return { ok: true, message };
}
function failure(error: { code?: string; message?: string } | null): TeamActionResult {
  if (error?.code === '23505') return { ok: false, message: 'You already have a team post. Refresh to edit your existing post.' };
  if (error?.code === '23514') return { ok: false, message: 'Check your profile fields and team size, then try again.' };
  if (['42703', 'PGRST202', 'PGRST204', 'PGRST205'].includes(error?.code ?? '')) return { ok: false, message: 'These teammate tools are temporarily unavailable. Try again later.' };
  return { ok: false, message: error?.code === 'P0001' ? error.message ?? 'This change could not be saved.' : 'This change could not be saved. Refresh and try again.' };
}

export async function setTeamListing(listed: boolean, found = false): Promise<TeamActionResult> {
  const access = await requireTeamAccess();
  if (!access.ok || typeof listed !== 'boolean' || typeof found !== 'boolean') return failure(null);
  if (listed) {
    const { data: profile, error: profileError } = await access.session.from('profiles').select(LISTING_COLUMNS).eq('id', access.user.id).maybeSingle();
    if (profileError) return failure(profileError);
    if (!profile) return failure(null);
    const issue = teammateListingIssue(profile);
    if (issue) return { ok: false, message: `${issue} Open Edit profile to finish your card.`, missing: missingListingFields(profile) };
  }
  const { error } = await access.session.rpc('confirm_teammate_availability', { p_listed: listed, p_found: found });
  if (error?.code === 'PGRST202') {
    // Keep the pre-migration visibility control functional.
    const legacy = await access.session.from('profiles').update({ looking_for_team: listed }).eq('id', access.user.id).select('id').maybeSingle();
    if (legacy.error || !legacy.data) return failure(legacy.error);
  } else if (error) return failure(error);
  return done(found ? 'Congrats on finding your team! Your listing is hidden.' : listed ? "You're visible to other hackers." : "You're hidden from the directory.");
}

export async function saveTeammateProfile(form: FormData): Promise<ProfileSaveResult> {
  const access = await requireTeamAccess();
  if (!access.ok) return failure(null);
  const parsed = teammateProfileSchema.safeParse(profileInput(form));
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0].message };
  const profile = parsed.data;
  if (profile.looking_for_team) {
    const issue = teammateListingIssue(profile);
    if (issue) return { ok: false, message: issue, missing: missingListingFields(profile) };
  }
  const { error, data } = await access.session.from('profiles').update({ ...profile,
    github_url: safeWebUrl(profile.github_url),
    linkedin_url: safeWebUrl(profile.linkedin_url), instagram_url: safeWebUrl(profile.instagram_url),
  }).eq('id', access.user.id).select('id,looking_for_team').maybeSingle();
  if (error || !data) return failure(error);
  // A database trigger keeps team members hidden, so report what was actually stored.
  return { ...done('Your teammate profile is saved.'), listed: data.looking_for_team === true };
}

export async function updateBookmark(targetId: string, enabled: boolean): Promise<TeamActionResult> {
  const access = await requireTeamAccess();
  if (!access.ok || !uuid.safeParse(targetId).success || typeof enabled !== 'boolean') return failure(null);
  const { error } = await access.session.rpc('set_teammate_bookmark', {
    p_target: targetId, p_saved: enabled,
  });
  return error ? failure(error) : done(enabled ? 'Profile saved privately.' : 'Profile removed from saved.');
}

export async function saveRecruitingTeam(form: FormData): Promise<TeamActionResult> {
  const access = await requireTeamAccess();
  if (!access.ok) return failure(null);
  const parsed = recruitingTeamSchema.safeParse(recruitingInput(form));
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0].message };
  const id = String(form.get('id') ?? '');
  if (id && !uuid.safeParse(id).success) return failure(null);
  // Team cards show the poster's profile links; those are only readable for listed hackers.
  const { data: owner, error: ownerError } = await access.session.from('profiles')
    .select('looking_for_team,linkedin_url,github_url,instagram_url').eq('id', access.user.id).maybeSingle();
  if (ownerError || !owner) return failure(ownerError);
  const reachable = [owner.linkedin_url, owner.github_url, owner.instagram_url].some(url => safeWebUrl(url ?? null));
  if (!reachable) {
    return { ok: false, message: 'Add a LinkedIn, GitHub, or Instagram link on your profile before publishing a team post.' };
  }
  if (owner.looking_for_team !== true) {
    return { ok: false, message: 'Make your hacker profile visible before publishing a team post, so others can reach you.' };
  }
  const query = id ? access.session.from('recruiting_teams').update(parsed.data).eq('id', id).eq('owner_id', access.user.id)
    : access.session.from('recruiting_teams').insert({ ...parsed.data, owner_id: access.user.id });
  const { data, error } = await query.select('id').maybeSingle();
  return error || !data ? failure(error) : done(id ? 'Team post updated.' : 'Your team post is published. Hackers can reach you through the links on your profile.');
}

export async function leaveTeam(teamId: string, disband = false): Promise<TeamActionResult> {
  const access = await requireTeamAccess();
  if (!access.ok || !uuid.safeParse(teamId).success || typeof disband !== 'boolean') return failure(null);
  const query = disband ? access.session.from('recruiting_teams').delete().eq('id', teamId).eq('owner_id', access.user.id)
    : access.session.from('team_memberships').delete().eq('team_id', teamId).eq('user_id', access.user.id);
  const { error, data } = await query.select('id').maybeSingle();
  return error || !data ? failure(error) : done(disband ? 'Team post removed. You can make your hacker profile visible again.' : 'You left the existing roster. Reconfirm your availability to appear in the directory again.');
}
