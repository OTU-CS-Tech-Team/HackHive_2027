import { describe, expect, it } from "vitest";
import {
  defaultEventDayKey,
  EVENT_DAY_KEYS,
  formatEventDayTab,
  isFullyWithinEventWindow,
  overlapsEventWindow,
} from "@/lib/event-dates";
import { fromLocalInput } from "@/lib/time";

describe("event window", () => {
  it("lists the three hackathon days", () => {
    expect(EVENT_DAY_KEYS).toEqual(["2027-01-29", "2027-01-30", "2027-01-31"]);
  });

  it("accepts events fully inside the window, including Sunday ending at Monday midnight", () => {
    expect(isFullyWithinEventWindow(fromLocalInput("2027-01-29T18:00"), fromLocalInput("2027-01-30T02:00"))).toBe(true);
    expect(isFullyWithinEventWindow(fromLocalInput("2027-01-31T22:00"), fromLocalInput("2027-02-01T00:00"))).toBe(true);
  });

  it("rejects events that start or end outside the hackathon", () => {
    expect(isFullyWithinEventWindow(fromLocalInput("2027-01-28T23:00"), fromLocalInput("2027-01-29T01:00"))).toBe(false);
    expect(isFullyWithinEventWindow(fromLocalInput("2027-01-31T23:00"), fromLocalInput("2027-02-01T01:00"))).toBe(false);
    expect(isFullyWithinEventWindow(fromLocalInput("2026-12-12T01:25"), fromLocalInput("2026-12-13T00:00"))).toBe(false);
  });

  it("treats leftover test data as overlapping only when it touches the window", () => {
    expect(overlapsEventWindow(fromLocalInput("2026-12-12T01:25"), fromLocalInput("2026-12-13T00:00"))).toBe(false);
    expect(overlapsEventWindow(fromLocalInput("2027-01-28T22:00"), fromLocalInput("2027-01-29T02:00"))).toBe(true);
  });

  it("formats compact day tabs", () => {
    expect(formatEventDayTab("2027-01-29")).toEqual({ weekday: "Fri", date: "Jan 29" });
    expect(formatEventDayTab("2027-01-30")).toEqual({ weekday: "Sat", date: "Jan 30" });
    expect(formatEventDayTab("2027-01-31")).toEqual({ weekday: "Sun", date: "Jan 31" });
  });

  it("defaults to today during the event and the nearest day otherwise", () => {
    expect(defaultEventDayKey(null)).toBe("2027-01-29");
    expect(defaultEventDayKey(Date.parse(fromLocalInput("2027-01-30T15:00")))).toBe("2027-01-30");
    expect(defaultEventDayKey(Date.parse(fromLocalInput("2027-01-01T12:00")))).toBe("2027-01-29");
    expect(defaultEventDayKey(Date.parse(fromLocalInput("2027-02-10T12:00")))).toBe("2027-01-31");
  });
});
