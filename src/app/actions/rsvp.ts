'use server';

import { revalidatePath } from 'next/cache';
import type { Rsvp } from '@/lib/application/schema';
import { createClient } from '@/lib/supabase/server';

// Accepted hackers say whether they're coming. rsvp_application() (SQL) is the
// only thing that writes it and enforces the rules: only your own accepted
// application, and declining is final. "I'm coming" unlocks the hacker
// dashboard (is_accepted() checks it).

export type RsvpResult = { ok: boolean; message: string; rsvp: Rsvp | null };

const ANSWERS: readonly string[] = ['confirmed', 'declined'];

const MESSAGES: Record<string, { ok: boolean; message: string }> = {
  confirmed: { ok: true, message: "You're confirmed. Your full dashboard is unlocked!" },
  declined: { ok: true, message: "Thanks for letting us know. We've released your spot." },
  unchanged: { ok: true, message: 'Already saved.' },
  already_declined: { ok: false, message: "You've already given up your spot, so it can't be changed here. Email us if something's changed." },
  not_accepted: { ok: false, message: "There's no acceptance to answer. Refresh the page." },
};

export async function respondToInvite(answer: Rsvp): Promise<RsvpResult> {
  if (typeof answer !== 'string' || !ANSWERS.includes(answer)) return { ok: false, message: 'Pick an answer.', rsvp: null };
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, message: 'Log in to RSVP.', rsvp: null };

  const { data, error } = await supabase.rpc('rsvp_application', { p_answer: answer });
  if (error) {
    console.error('rsvp_application failed:', error);
    return { ok: false, message: "Your answer wasn't saved. Try again.", rsvp: null };
  }
  const result = typeof data === 'string' ? data : '';
  const outcome = MESSAGES[result] ?? { ok: false, message: "Your answer wasn't saved. Refresh and try again." };

  // The dashboard shell (tabs, sidebar) is in the layout, so refresh all of it.
  revalidatePath('/dashboard', 'layout');
  revalidatePath('/apply/status');
  revalidatePath('/admin/confirmed');
  revalidatePath('/admin/decisions');
  // Where they stand now, so the card can show it straight away.
  const rsvp: Rsvp | null =
    result === 'confirmed' || result === 'declined' ? result : result === 'unchanged' ? answer : result === 'already_declined' ? 'declined' : null;
  return { ...outcome, rsvp };
}
