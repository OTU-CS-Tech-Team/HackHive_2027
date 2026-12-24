import { fromLocalInput, toLocalInput } from "./time";

// Single source of truth for HackHive 2027 dates (Eastern / America/Toronto).
// Hero copy, schedule tabs, admin bounds, and scanner filters all read from here.
export const EVENT_DAY_KEYS = ["2027-01-29", "2027-01-30", "2027-01-31"] as const;
export type EventDayKey = (typeof EVENT_DAY_KEYS)[number];

export const EVENT_DATE_LABEL = "January 29–31, 2027";
export const EVENT_OPENS_DAY_LABEL = "January 29";

// datetime-local bounds for admin forms (Toronto wall time).
// Ends may land on Mon Feb 1 at 00:00 — end of Sunday, not a fourth event day.
export const EVENT_STARTS_MIN = `${EVENT_DAY_KEYS[0]}T00:00`;
export const EVENT_STARTS_MAX = `${EVENT_DAY_KEYS[2]}T23:59`;
export const EVENT_ENDS_MIN = `${EVENT_DAY_KEYS[0]}T00:01`;
export const EVENT_ENDS_MAX = "2027-02-01T00:00";

export function isEventDayKey(key: string): key is EventDayKey {
  return (EVENT_DAY_KEYS as readonly string[]).includes(key);
}

export function localDateKey(iso: string): string {
  return toLocalInput(iso).slice(0, 10);
}

/** Inclusive start (Fri 00:00) and exclusive-of-later end (Mon 00:00) in ms. */
export function eventWindowMs() {
  const start = Date.parse(fromLocalInput(`${EVENT_DAY_KEYS[0]}T00:00`));
  const end = Date.parse(fromLocalInput(EVENT_ENDS_MAX));
  return { start, end };
}

export function overlapsEventWindow(startsAt: string, endsAt: string): boolean {
  const { start, end } = eventWindowMs();
  const s = Date.parse(startsAt);
  const e = Date.parse(endsAt);
  return Number.isFinite(s) && Number.isFinite(e) && s < end && e > start;
}

/** True when the whole event sits inside the hackathon window (admin create/edit). */
export function isFullyWithinEventWindow(startsAt: string, endsAt: string): boolean {
  const { start, end } = eventWindowMs();
  const s = Date.parse(startsAt);
  const e = Date.parse(endsAt);
  return Number.isFinite(s) && Number.isFinite(e) && s >= start && e <= end;
}

/** Compact tab label: { weekday: "Fri", date: "Jan 29" }. */
export function formatEventDayTab(key: string): { weekday: string; date: string } {
  const label = new Date(`${key}T12:00:00Z`).toLocaleDateString("en-US", {
    timeZone: "UTC",
    weekday: "short",
    month: "short",
    day: "numeric",
  });
  const [weekday, date] = label.split(", ");
  return { weekday: weekday ?? label, date: date ?? "" };
}

/** Scanner-style chip: "Fri, Jan 29". */
export function formatEventDayChip(key: string): string {
  const { weekday, date } = formatEventDayTab(key);
  return date ? `${weekday}, ${date}` : weekday;
}

/**
 * Day to open on: today while the hackathon is underway, otherwise the nearest
 * event day (first if before, last if after). Before mount, prefer Friday.
 */
export function defaultEventDayKey(nowMs: number | null): EventDayKey {
  if (nowMs === null) return EVENT_DAY_KEYS[0];
  const key = localDateKey(new Date(nowMs).toISOString());
  if (isEventDayKey(key)) return key;
  return key < EVENT_DAY_KEYS[0] ? EVENT_DAY_KEYS[0] : EVENT_DAY_KEYS[EVENT_DAY_KEYS.length - 1];
}
