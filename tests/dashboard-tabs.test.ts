import { describe, expect, it } from "vitest";
import {
  DEFAULT_PROFILE_VIEW,
  isTab,
  parseProfileView,
  profileHref,
  TABS,
} from "@/lib/dashboard-tabs";

describe("dashboard tabs", () => {
  it("lists Profile after Your bee and no longer has a top-level Passport tab", () => {
    expect(Object.keys(TABS)).toEqual([
      "schedule",
      "application",
      "team",
      "checkout",
      "hunt",
      "shop",
      "bee",
      "profile",
    ]);
    expect(isTab("passport")).toBe(false);
    expect(isTab("profile")).toBe(true);
  });

  it("defaults Profile to Personal info and deep-links Passport with view=", () => {
    expect(DEFAULT_PROFILE_VIEW).toBe("info");
    expect(parseProfileView(undefined)).toBe("info");
    expect(parseProfileView("passport")).toBe("passport");
    expect(profileHref()).toBe("/dashboard?tab=profile");
    expect(profileHref("passport")).toBe("/dashboard?tab=profile&view=passport");
    expect(profileHref("passport", { preview: true })).toBe("/dashboard?tab=profile&view=passport&preview=hacker");
  });
});
