import { describe, expect, it, vi } from "vitest";
import { huntIsLocked } from "../src/lib/dashboard/hunt-lock";
import { isHuntOpen, HUNT_OPENS_AT } from "../src/lib/pirate-map-scene";

describe("huntIsLocked", () => {
  const opensAt = Date.parse("2027-01-29T00:00:00-05:00");

  it("locks non-admins before the open time", () => {
    expect(huntIsLocked(opensAt, opensAt - 1, false)).toBe(true);
  });

  it("unlocks non-admins at and after the open time", () => {
    expect(huntIsLocked(opensAt, opensAt, false)).toBe(false);
    expect(huntIsLocked(opensAt, opensAt + 1, false)).toBe(false);
  });

  it("never locks effective admins, even before open", () => {
    expect(huntIsLocked(opensAt, opensAt - 60_000, true)).toBe(false);
  });
});

describe("isHuntOpen", () => {
  it("matches the same wall-clock boundary as huntIsLocked for non-admins", () => {
    const before = new Date(HUNT_OPENS_AT.getTime() - 1);
    const at = new Date(HUNT_OPENS_AT.getTime());
    expect(isHuntOpen(before)).toBe(false);
    expect(isHuntOpen(at)).toBe(true);
    expect(huntIsLocked(HUNT_OPENS_AT.getTime(), before.getTime(), false)).toBe(!isHuntOpen(before));
    expect(huntIsLocked(HUNT_OPENS_AT.getTime(), at.getTime(), false)).toBe(!isHuntOpen(at));
  });
});

describe("claimHuntPoints time gate", () => {
  it("refuses non-admins before the hunt opens", async () => {
    vi.resetModules();
    vi.doMock("../src/lib/pirate-map-scene", async () => {
      const actual = await vi.importActual<typeof import("../src/lib/pirate-map-scene")>("../src/lib/pirate-map-scene");
      return {
        ...actual,
        isHuntOpen: () => false,
      };
    });
    vi.doMock("../src/lib/supabase/server", () => ({
      createClient: async () => ({
        auth: { getUser: async () => ({ data: { user: { id: "user-1" } } }) },
        from: () => ({
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({ data: null }),
            }),
          }),
        }),
        rpc: async () => ({ data: 100, error: null }),
      }),
    }));
    vi.doMock("next/cache", () => ({ revalidatePath: vi.fn() }));

    const { claimHuntPoints } = await import("../src/app/dashboard/hunt-actions");
    await expect(claimHuntPoints()).resolves.toEqual({
      ok: false,
      message: "The hunt hasn't opened yet.",
    });
  });

  it("lets admins claim before the hunt opens", async () => {
    vi.resetModules();
    vi.doMock("../src/lib/pirate-map-scene", async () => {
      const actual = await vi.importActual<typeof import("../src/lib/pirate-map-scene")>("../src/lib/pirate-map-scene");
      return {
        ...actual,
        isHuntOpen: () => false,
      };
    });
    vi.doMock("../src/lib/supabase/server", () => ({
      createClient: async () => ({
        auth: { getUser: async () => ({ data: { user: { id: "admin-1" } } }) },
        from: () => ({
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({ data: { user_id: "admin-1" } }),
            }),
          }),
        }),
        rpc: async () => ({ data: 100, error: null }),
      }),
    }));
    vi.doMock("next/cache", () => ({ revalidatePath: vi.fn() }));

    const { claimHuntPoints } = await import("../src/app/dashboard/hunt-actions");
    await expect(claimHuntPoints()).resolves.toEqual({ ok: true, awarded: 100 });
  });
});
