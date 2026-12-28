"use server";

import { revalidatePath, updateTag } from "next/cache";
import { sendDecisionEmail } from "@/lib/application/decision-email";
import { after } from "next/server";
import { firstNameOf, sendItemRequestReviewedEmail } from "@/lib/email";
import { EVENT_DATE_LABEL, isFullyWithinEventWindow } from "@/lib/event-dates";
import { formatDateTime, fromLocalInput } from "@/lib/time";
import { cooldownAnchor, nextReminderAt, remainingDailyBudget, utcDayStartIso } from "@/lib/admin/draft-reminders";
import { processDraftReminderBatch } from "@/lib/admin/draft-reminder-queue";
import { draftReminderStore, loadLatestReminderSentAt } from "@/lib/admin/draft-reminder-store";
import { hiveDeps } from "@/lib/hive/openai";
import { roleDriveFileIds, trashDriveCopies } from "@/lib/indemnification/drive-mirror";
import { QUOTA_ERROR } from "@/lib/hive/errors";
import { scoreApplication, scoreUnscored } from "@/lib/hive/score";
import { TIER_LABELS, isTier, type Tier } from "@/lib/hive/tier";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { TABLES, type Field, type TableName } from "./tables";
import { HISTORY_PAGE_SIZE, REQUEST_COLUMNS, type HistoryCursor } from "./requests/query";
import type { ItemRequest } from "./requests/RequestQueue";

export type ScannedHacker = {
  id: string;
  name: string;
  email: string | null;
  school: string | null;
  avatar_url: string | null;
  balance: number;
  checkedIn: string[]; // event ids they already got points for
  emergency: { contact_name: string; contact_phone: string; relationship: string | null; medical_notes: string | null } | null;
};

export type ActionResult = { ok: boolean; message: string; balance?: number };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Bulk deletes take ids straight from the browser, so check every one.
const isIdList = (ids: unknown): ids is string[] =>
  Array.isArray(ids) && ids.length > 0 && ids.every((id) => typeof id === "string" && UUID.test(id));

const deletedMessage = (done: number, total: number, reasons: string[]) =>
  reasons.length ? [total > 1 && `Deleted ${done} of ${total}.`, ...new Set(reasons)].filter(Boolean).join(" ") : total > 1 ? `Deleted ${total}.` : "Deleted.";

// RLS (is_admin) is what actually guards these; this just gives a clear error.
async function requireAdmin() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const { data } = user
    ? await supabase.from("admin_users").select("user_id").eq("user_id", user.id).maybeSingle()
    : { data: null };
  if (!data) throw new Error("Admins only");
  return supabase;
}

type Supabase = Awaited<ReturnType<typeof requireAdmin>>;

async function balanceOf(supabase: Supabase, userId: string) {
  const { data } = await supabase.from("point_balances").select("balance").eq("user_id", userId).maybeSingle();
  return data?.balance ?? 0;
}

export async function lookupHacker(token: string): Promise<ScannedHacker | { error: string }> {
  const supabase = await requireAdmin();
  if (!UUID.test(token)) return { error: "That's not a HackHive pass." };

  const { data: tokenRow } = await supabase.from("checkin_tokens").select("user_id, expires_at").eq("token", token).maybeSingle();
  if (!tokenRow || new Date(tokenRow.expires_at) < new Date()) {
    return { error: "Code expired. Ask them to refresh their dashboard." };
  }

  const userId = tokenRow.user_id;
  const [{ data: profile }, { data: emergency }, balance, { data: attended }] = await Promise.all([
    supabase.from("profiles").select("full_name, email, school, avatar_url").eq("id", userId).single(),
    supabase.from("emergency_info").select("contact_name, contact_phone, relationship, medical_notes").eq("user_id", userId).maybeSingle(),
    balanceOf(supabase, userId),
    supabase.from("point_transactions").select("event_id").eq("user_id", userId).not("event_id", "is", null),
  ]);

  return {
    id: userId,
    name: profile?.full_name || profile?.email || "Hacker",
    email: profile?.email ?? null,
    school: profile?.school ?? null,
    avatar_url: profile?.avatar_url ?? null,
    balance,
    checkedIn: (attended ?? []).map((row) => row.event_id as string),
    emergency,
  };
}

async function insertTransaction(
  supabase: Supabase,
  row: { user_id: string; amount: number; reason: string; event_id?: string; shop_item_id?: string },
  success: string,
): Promise<ActionResult> {
  const { error } = await supabase.from("point_transactions").insert(row);
  if (error) {
    // 23505 = the once-per-event unique index; P0001 = a raise from the redeem trigger.
    const message = error.code === "23505" ? "Already got points for this event." : error.message;
    return { ok: false, message };
  }
  return { ok: true, message: success, balance: await balanceOf(supabase, row.user_id) };
}

export async function awardEventPoints(userId: string, eventId: string): Promise<ActionResult> {
  const supabase = await requireAdmin();
  const { data: event } = await supabase.from("events").select("title, points").eq("id", eventId).single();
  if (!event || event.points <= 0) return { ok: false, message: "That event has no points." };
  return insertTransaction(
    supabase,
    { user_id: userId, amount: event.points, reason: event.title, event_id: eventId },
    `+${event.points} for ${event.title}`,
  );
}

export async function awardPoints(userId: string, amount: number, reason: string): Promise<ActionResult> {
  const supabase = await requireAdmin();
  if (!Number.isInteger(amount) || amount === 0 || !reason.trim()) return { ok: false, message: "Need a non-zero amount and a reason." };
  return insertTransaction(supabase, { user_id: userId, amount, reason: reason.trim() }, `${amount > 0 ? "+" : ""}${amount} for ${reason.trim()}`);
}

export async function redeemItem(userId: string, itemId: string): Promise<ActionResult> {
  const supabase = await requireAdmin();
  const { data: item } = await supabase.from("shop_items").select("name").eq("id", itemId).single();
  if (!item) return { ok: false, message: "Item not found." };
  // The trigger replaces the amount with the item's real cost and checks stock/balance.
  return insertTransaction(supabase, { user_id: userId, amount: -1, reason: item.name, shop_item_id: itemId }, `Redeemed ${item.name}`);
}

// Decisions are staged and released in waves: see ./decisions/actions.ts.

export async function resendDecisionEmail(id: string): Promise<ActionResult> {
  const supabase = await requireAdmin();
  if (!UUID.test(id)) return { ok: false, message: "Applicant not found." };
  const { data: applicant } = await supabase.from("applications").select("email, first_name, decision").eq("id", id).maybeSingle();
  if (!applicant?.decision) return { ok: false, message: "There's no decision to email yet." };
  // Their wave email hasn't gone yet: sending now as well would email them twice.
  const { count: unsent, error: unsentError } = await supabase
    .from("wave_emails")
    .select("application_id", { count: "exact", head: true })
    .eq("application_id", id)
    .is("sent_at", null);
  if (unsentError) return { ok: false, message: "Couldn't check their wave email. Refresh and try again." };
  if (unsent) return { ok: false, message: "Their decision email from a wave hasn't gone out yet. Use Retry on the Decisions page instead." };
  const { sent, error } = await sendDecisionEmail({ to: applicant.email, firstName: applicant.first_name, decision: applicant.decision });
  return sent
    ? { ok: true, message: `Emailed ${applicant.email} again.` }
    : { ok: false, message: `The email to ${applicant.email} failed (${error}). Try again in a moment.` };
}

export type ReminderRunResult =
  | {
      ok: true;
      runId: string;
      queued: number;
      sent: number;
      skipped: number;
      pending: number;
      failed: { email: string; error: string }[];
    }
  | { ok: false; message: string; sent?: number; pending?: number; queued?: number };

export type ReminderCancelResult = { ok: true; cancelled: number } | { ok: false; message: string };

// Snapshots every current draft into draft_reminder_queue, sends up to today's
// remaining UTC-day budget, and leaves the rest pending for the daily cron.
// Blocked while a prior run still has pending rows, or while the 24h cooldown
// after the latest start/send is active.
export async function startDraftReminderRun(): Promise<ReminderRunResult> {
  const supabase = await requireAdmin();
  const store = draftReminderStore(supabase);

  let pendingExisting = 0;
  try {
    pendingExisting = await store.countPending();
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : "Couldn't check the reminder queue." };
  }
  if (pendingExisting > 0) {
    return {
      ok: false,
      message: `A reminder run still has ${pendingExisting} email${pendingExisting === 1 ? "" : "s"} queued for later days. Cancel it first, or wait for the daily send to finish.`,
    };
  }

  const { data: last, error: lastError } = await supabase
    .from("draft_reminder_runs")
    .select("started_at")
    .order("started_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (lastError) return { ok: false, message: lastError.message };

  let lastSentAt: string | null = null;
  try {
    lastSentAt = await loadLatestReminderSentAt(supabase);
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : "Couldn't check recent reminder sends." };
  }

  const anchor = cooldownAnchor(last?.started_at, lastSentAt);
  const next = nextReminderAt(anchor);
  if (next && next > Date.now()) {
    return {
      ok: false,
      message: `A reminder already went out on ${formatDateTime(anchor!)}. The next one can go out on ${formatDateTime(new Date(next).toISOString())}.`,
    };
  }

  let sentToday = 0;
  try {
    sentToday = await store.countSentSince(utcDayStartIso());
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : "Couldn't check today's reminder budget." };
  }
  const budget = remainingDailyBudget(sentToday);
  if (budget < 1) {
    return {
      ok: false,
      message: `Today's draft-reminder budget is already used (${sentToday} sent since ${utcDayStartIso()}). Try again after midnight UTC.`,
    };
  }

  const { data: drafts, error: draftsError } = await supabase.from("applications").select("id").eq("status", "draft");
  if (draftsError) return { ok: false, message: draftsError.message };
  const draftIds = (drafts ?? []).map((row) => row.id as string);
  if (!draftIds.length) return { ok: false, message: "Nothing to send." };

  const {
    data: { user },
  } = await supabase.auth.getUser();
  const { data: run, error: runError } = await supabase
    .from("draft_reminder_runs")
    .insert({ recipients: draftIds.length, sent_by: user!.id })
    .select("id")
    .single();
  if (runError) return { ok: false, message: runError.message };

  const { error: queueError } = await supabase.from("draft_reminder_queue").insert(
    draftIds.map((application_id) => ({ run_id: run.id, application_id })),
  );
  if (queueError) {
    return { ok: false, message: `Queued the run, but couldn't snapshot drafts: ${queueError.message}` };
  }

  let batch: Awaited<ReturnType<typeof processDraftReminderBatch>>;
  try {
    batch = await processDraftReminderBatch(store, { limit: budget });
  } catch (error) {
    let pending = draftIds.length;
    try {
      pending = await store.countPending();
    } catch {
      // Keep the queued total as a safe upper bound.
    }
    revalidatePath("/admin/applicants");
    return {
      ok: false,
      message: `Queued ${draftIds.length} drafts, but today's send failed partway: ${error instanceof Error ? error.message : "unknown error"}. Check how many went out above, and leave the rest for the daily cron.`,
      queued: draftIds.length,
      pending,
    };
  }

  let pending = 0;
  try {
    pending = await store.countPending();
  } catch {
    pending = Math.max(0, draftIds.length - batch.sent - batch.skipped - batch.failed.length);
  }
  revalidatePath("/admin/applicants");
  return {
    ok: true,
    runId: run.id,
    queued: draftIds.length,
    sent: batch.sent,
    skipped: batch.skipped,
    pending,
    failed: batch.failed.map(({ email, error }) => ({ email, error })),
  };
}

// Stops an active queued run: remaining pending rows become skipped so the cron
// won't email them on later days. Does not unsend anything already delivered.
export async function cancelDraftReminderRun(runId: string): Promise<ReminderCancelResult> {
  const supabase = await requireAdmin();
  if (!UUID.test(runId)) return { ok: false, message: "Unknown reminder run." };

  const store = draftReminderStore(supabase);
  try {
    const cancelled = await store.cancelPending(runId);
    revalidatePath("/admin/applicants");
    return { ok: true, cancelled };
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : "Couldn't cancel the reminder run." };
  }
}

// Resumes, avatars and indemnification forms live in Storage, so the account's cascade doesn't reach them.
async function removeUserFiles(service: ReturnType<typeof createServiceClient>, userId: string, buckets = ["resumes", "avatars", "indemnifications"]) {
  const removed = await Promise.all(
    buckets.map(async (bucket) => {
      const { data, error } = await service.storage.from(bucket).list(userId, { limit: 1000 });
      if (error) return false;
      if (!data.length) return true;
      const { error: removeError } = await service.storage.from(bucket).remove(data.map((file) => `${userId}/${file.name}`));
      return !removeError;
    }),
  );
  return removed.every(Boolean);
}

// Permanent. Removes the account, and the application, profile, points and team
// posts cascade from it. An admin's application was only a test, so for admins
// just the application and its files go and the account stays (this also covers
// deleting yourself).
export async function deleteApplicant(id: string): Promise<ActionResult> {
  const supabase = await requireAdmin();
  if (!UUID.test(id)) return { ok: false, message: "Applicant not found." };
  const { data: applicant } = await supabase.from("applications").select("user_id, email, drive_file_id").eq("id", id).maybeSingle();
  if (!applicant) return { ok: false, message: "Applicant not found." };
  // Accepted applicants have a copy of their form in Google Drive; it goes to the
  // Drive trash once the delete succeeds (after the response, best effort).
  const trashLater = (fileIds: (string | null)[]) => {
    if (fileIds.some(Boolean)) after(() => trashDriveCopies(fileIds));
  };

  // admin_users only lets admins read their own row, so this needs the service role.
  const service = createServiceClient();
  const { data: targetAdmin, error: lookupError } = await service
    .from("admin_users")
    .select("user_id")
    .eq("user_id", applicant.user_id)
    .maybeSingle();
  if (lookupError) return { ok: false, message: `Couldn't check ${applicant.email}: ${lookupError.message}` };
  if (targetAdmin) {
    // Applications have no delete policy, hence the service role.
    const { error } = await service.from("applications").delete().eq("id", id);
    if (error) return { ok: false, message: `Couldn't delete ${applicant.email}'s application: ${error.message}` };
    trashLater([applicant.drive_file_id]);
    revalidatePath("/admin", "layout");
    return (await removeUserFiles(service, applicant.user_id, ["resumes", "indemnifications"]))
      ? { ok: true, message: `Deleted ${applicant.email}'s application. Their admin account stays.` }
      : { ok: false, message: `Deleted ${applicant.email}'s application, but its files couldn't all be removed from Storage.` };
  }

  // Deleting the account cascades to their judge/mentor/volunteer applications too,
  // so note those Drive files first.
  const roleFiles = await roleDriveFileIds(applicant.user_id);
  // Account first, so a failure here leaves their resume in place.
  const { error } = await service.auth.admin.deleteUser(applicant.user_id);
  if (error) return { ok: false, message: `Couldn't delete ${applicant.email}: ${error.message}` };
  trashLater([applicant.drive_file_id, ...roleFiles]);
  revalidatePath("/admin", "layout");

  return (await removeUserFiles(service, applicant.user_id))
    ? { ok: true, message: `Deleted ${applicant.email}.` }
    : { ok: false, message: `Deleted ${applicant.email}, but some of their files couldn't be removed from Storage.` };
}

// Each one goes through deleteApplicant, so the admin check and file cleanup apply to all of them.
export async function deleteApplicants(ids: string[]): Promise<ActionResult> {
  if (!isIdList(ids)) return { ok: false, message: "Nothing selected." };
  const results = await Promise.all(ids.map((id) => deleteApplicant(id)));
  if (results.length === 1) return results[0];
  const failed = results.filter((result) => !result.ok);
  return { ok: !failed.length, message: deletedMessage(results.length - failed.length, results.length, failed.map((result) => result.message)) };
}

// One delete per row, so a row that's still in use doesn't hold back the rest.
async function deleteByIds(table: TableName | "events", ids: unknown, inUse?: string): Promise<ActionResult> {
  if (!isIdList(ids)) return { ok: false, message: "Nothing selected." };
  const supabase = await requireAdmin();
  const results = await Promise.all(ids.map((id) => supabase.from(table).delete().eq("id", id)));
  const errors = results.flatMap(({ error }) => (error ? [error] : []));
  if (errors.length < ids.length) revalidatePath("/admin", "layout");
  // 23503: still referenced, e.g. a redeemed shop item or a category events use.
  const reasons = errors.map((error) => (error.code === "23503" && inUse ? inUse : error.message));
  return { ok: !errors.length, message: deletedMessage(ids.length - errors.length, ids.length, reasons) };
}

// Creates an event, or updates one when the form carries an id.
export async function saveEvent(formData: FormData): Promise<string> {
  const supabase = await requireAdmin();
  const get = (key: string) => String(formData.get(key) ?? "").trim();
  const id = get("id");
  const title = get("title");
  const category_id = get("category_id");
  const points = Number(get("points") || 0);
  if (!title || !UUID.test(category_id)) return "Title and category are required.";
  if (!Number.isInteger(points) || points < 0) return "Points must be a whole number, 0 or more.";

  let starts_at: string, ends_at: string;
  try {
    starts_at = fromLocalInput(get("starts_at"));
    ends_at = fromLocalInput(get("ends_at"));
  } catch {
    return "Start and end times are required.";
  }
  if (ends_at <= starts_at) return "End time has to be after the start.";
  if (!isFullyWithinEventWindow(starts_at, ends_at)) {
    return `Events must fall within ${EVENT_DATE_LABEL} (Eastern). Overnight into Monday 12:00 AM is OK.`;
  }

  const row = {
    title,
    category_id,
    starts_at,
    ends_at,
    points,
    location: get("location") || null,
    host: get("host") || null,
    description: get("description") || null,
  };
  const { error } = id ? await supabase.from("events").update(row).eq("id", id) : await supabase.from("events").insert(row);
  // 23503: the category was deleted while this form was open.
  if (error?.code === "23503") return "That category no longer exists. Reload and pick another.";
  if (error) return error.message;
  updateTag("events");
  revalidatePath("/admin", "layout");
  return id ? "Saved." : `Added ${title}.`;
}

// Points already awarded for these stay (event_id is set null).
export async function deleteEvents(ids: string[]): Promise<ActionResult> {
  const result = await deleteByIds("events", ids);
  updateTag("events");
  return result;
}

// Sponsors, speakers/judges, shop items: validated against the same config the form is built from.
export async function saveRow(table: TableName, formData: FormData): Promise<string> {
  if (!Object.hasOwn(TABLES, table)) return "Unknown table.";
  const supabase = await requireAdmin();
  const config = TABLES[table];
  const row: Record<string, string | number | boolean | null> = {};

  for (const field of config.fields as Field[]) {
    const raw = String(formData.get(field.name) ?? "").trim();
    if (field.type === "checkbox") {
      row[field.name] = raw === "on";
    } else if (!raw) {
      if (field.required) return `${field.label} is required.`;
      row[field.name] = field.type === "number" && !field.nullable ? 0 : null;
    } else if (field.type === "number") {
      const value = Number(raw);
      if (!Number.isInteger(value) || value < (field.min ?? 0)) return `${field.label} must be a whole number, ${field.min ?? 0} or more.`;
      row[field.name] = value;
    } else if (field.options && !Object.hasOwn(field.options, raw)) {
      return `Pick a ${field.label.toLowerCase()}.`;
    } else if ((field.type === "url" || field.type === "image") && !/^https?:\/\/\S+$/i.test(raw)) {
      // Rendered as href/src on public pages, so no javascript: URLs.
      return `${field.label} must be a link starting with https://`;
    } else {
      row[field.name] = raw;
    }
  }

  const id = String(formData.get("id") ?? "");
  const { error } = id ? await supabase.from(table).update(row).eq("id", id) : await supabase.from(table).insert(row);
  if (error) return error.message;
  if ("cacheTag" in config) updateTag(config.cacheTag);
  revalidatePath("/admin", "layout");
  return id ? "Saved." : `Added ${row.name}.`;
}

// First come, first served: only the oldest pending request can be reviewed.
export async function reviewItemRequest(id: string, decision: "accepted" | "rejected", note: string): Promise<ActionResult> {
  const supabase = await requireAdmin();
  if (decision !== "accepted" && decision !== "rejected") return { ok: false, message: "Unknown decision." };

  const { data: next } = await supabase
    .from("item_requests")
    .select("id")
    .eq("status", "pending")
    .order("queue_number")
    .limit(1)
    .maybeSingle();
  if (next?.id !== id) return { ok: false, message: "That's not the next request in line. Refresh the page." };

  const {
    data: { user },
  } = await supabase.auth.getUser();
  // The status filter stops two admins reviewing the same request at once.
  const { data, error } = await supabase
    .from("item_requests")
    .update({ status: decision, reviewed_by: user!.id, reviewed_at: new Date().toISOString(), admin_note: note.trim() || null })
    .eq("id", id)
    .eq("status", "pending")
    .select("id, items, admin_note, requester:profiles!user_id(email, full_name)");
  if (error) return { ok: false, message: error.message };
  if (!data.length) return { ok: false, message: "Someone already reviewed this one. Refresh the page." };
  revalidatePath("/admin/requests");
  // The request leaves the hacker's dashboard, and everyone behind it moves up a place.
  revalidatePath("/dashboard");

  // Tell the hacker, after the response so a slow or failed email never holds up the review.
  const [reviewed] = data;
  type Requester = { email: string | null; full_name: string | null };
  const joined = reviewed.requester as Requester | Requester[] | null;
  const requester = Array.isArray(joined) ? joined[0] : joined;
  const email = requester?.email;
  const firstName = firstNameOf(requester?.full_name);
  if (email) {
    after(() =>
      sendItemRequestReviewedEmail(email, {
        firstName,
        items: reviewed.items,
        decision,
        note: reviewed.admin_note,
      }),
    );
  }
  return { ok: true, message: decision === "accepted" ? "Accepted." : "Rejected." };
}

// Only reviewed requests can be deleted; pending ones have to go through the queue.
export type HistoryPage =
  | { ok: true; requests: ItemRequest[]; hasMore: boolean }
  | { ok: false; message: string };

// One page of reviewed requests, most recently reviewed first, starting just after
// `cursor` (or from the top without one). Keyset pagination on (reviewed_at, id)
// rather than offsets, so reviewing or deleting requests between pages can't make
// one skip or repeat. Asks for one extra row to tell whether there's another page.
export async function loadRequestHistory(cursor: HistoryCursor | null): Promise<HistoryPage> {
  const supabase = await requireAdmin();
  let query = supabase
    .from("item_requests")
    .select(REQUEST_COLUMNS)
    .neq("status", "pending")
    .order("reviewed_at", { ascending: false, nullsFirst: false })
    .order("id", { ascending: false })
    .limit(HISTORY_PAGE_SIZE + 1);

  if (cursor) {
    if (!UUID.test(cursor.id)) return { ok: false, message: "Unknown request." };
    if (cursor.reviewedAt === null) {
      // Past the last reviewed request: only the ones with no review time are left.
      query = query.is("reviewed_at", null).lt("id", cursor.id);
    } else {
      if (Number.isNaN(Date.parse(cursor.reviewedAt))) return { ok: false, message: "Unknown request." };
      const at = `"${cursor.reviewedAt}"`;
      query = query.or(`reviewed_at.lt.${at},and(reviewed_at.eq.${at},id.lt.${cursor.id}),reviewed_at.is.null`);
    }
  }

  const { data, error } = await query;
  if (error) return { ok: false, message: error.message };
  const rows = (data ?? []) as unknown as ItemRequest[];
  return { ok: true, requests: rows.slice(0, HISTORY_PAGE_SIZE), hasMore: rows.length > HISTORY_PAGE_SIZE };
}

// `deleted` lets the history drop them from pages loaded with "Load more" too.
export async function deleteItemRequests(ids: string[]): Promise<ActionResult & { deleted?: string[] }> {
  if (!isIdList(ids)) return { ok: false, message: "Nothing selected." };
  const supabase = await requireAdmin();

  const { data, error } = await supabase.from("item_requests").delete().in("id", ids).neq("status", "pending").select("id");
  if (error) return { ok: false, message: error.message };
  const deleted = data.map((row) => row.id as string);
  if (deleted.length) revalidatePath("/admin/requests");
  const missed = deleted.length < ids.length ? ["Some are gone or still pending. Refresh the page."] : [];
  return { ok: !missed.length, message: deletedMessage(deleted.length, ids.length, missed), deleted };
}

export async function deleteRows(table: TableName, ids: string[]): Promise<ActionResult> {
  if (!Object.hasOwn(TABLES, table)) return { ok: false, message: "Unknown table." };
  const config = TABLES[table];
  const result = await deleteByIds(table, ids, "inUse" in config ? config.inUse : undefined);
  if ("cacheTag" in config) updateTag(config.cacheTag);
  return result;
}

// Hive Mind ------------------------------------------------------------------
// Suggestions only: none of these touch an application's decision.

export type ScoreBatchResult = ActionResult & { scored: number; failed: number; remaining: number; quota?: boolean };

/** Scores the next few unscored applicants. The page calls it repeatedly until none are left. */
export async function scoreHiveBacklog(): Promise<ScoreBatchResult> {
  await requireAdmin();
  try {
    const { scored, failed, remaining, quota } = await scoreUnscored(hiveDeps());
    revalidatePath("/admin", "layout");
    if (quota) return { ok: false, message: QUOTA_ERROR, scored, failed, remaining, quota };
    return { ok: failed === 0, message: `Scored ${scored}${failed ? `, ${failed} failed` : ""}. ${remaining} left.`, scored, failed, remaining };
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : "Scoring failed.", scored: 0, failed: 0, remaining: -1 };
  }
}

export async function rescoreApplicant(id: string): Promise<ActionResult> {
  await requireAdmin();
  if (!UUID.test(id)) return { ok: false, message: "Applicant not found." };
  let result: Awaited<ReturnType<typeof scoreApplication>>;
  try {
    result = await scoreApplication(id, hiveDeps());
  } catch (error) {
    // e.g. OPENAI_API_KEY isn't set
    return { ok: false, message: `Scoring failed (${error instanceof Error ? error.message : "unknown error"}).` };
  }
  revalidatePath("/admin", "layout");
  if (result.ok) return { ok: true, message: `Re-scored: suggested ${TIER_LABELS[result.tier]}.` };
  const kept = result.keptScore ? " The previous score is kept." : "";
  return { ok: false, message: result.quota ? `${QUOTA_ERROR}${kept}` : `Scoring failed (${result.error}).${kept} Try again in a moment.` };
}

/** Moves an applicant to another tier (reason required), or back to the suggested tier with tier = null. */
export async function overrideTier(id: string, tier: Tier | null, reason: string): Promise<ActionResult> {
  const supabase = await requireAdmin();
  const note = typeof reason === "string" ? reason.trim().slice(0, 500) : "";
  if (!UUID.test(id) || (tier !== null && !isTier(tier))) return { ok: false, message: "Pick a tier." };
  if (tier && !note) return { ok: false, message: "Add a reason for moving them." };

  const {
    data: { user },
  } = await supabase.auth.getUser();
  const { data, error } = await supabase
    .from("hive_scores")
    .update({
      tier_override: tier,
      override_reason: note || (tier ? null : "Reset to suggested tier"),
      overridden_by: user?.id ?? null,
      overridden_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    })
    .eq("application_id", id)
    .select("application_id");
  if (error) return { ok: false, message: error.message };
  if (!data.length) return { ok: false, message: "Score them first, then move their tier." };
  revalidatePath("/admin", "layout");
  return { ok: true, message: tier ? `Moved to ${TIER_LABELS[tier]}.` : "Back to the suggested tier." };
}
