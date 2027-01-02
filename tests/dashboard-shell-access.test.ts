import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const { state, createSessionClient } = vi.hoisted(() => {
  const state = {
    user: { id: "user-1", email: "a@example.test" } as { id: string; email: string } | null,
    admin: false,
    decision: null as string | null,
    rsvp: null as string | null,
    profile: { full_name: "Ada", avatar_url: null as string | null },
  };

  const from = (table: string) => {
    const result =
      table === "profiles"
        ? { data: state.profile, error: null }
        : table === "admin_users"
          ? { data: state.admin ? { user_id: state.user?.id } : null, error: null }
          : table === "applications"
            ? { data: state.decision ? { decision: state.decision, rsvp: state.rsvp } : null, error: null }
            : { data: null, error: null };

    return {
      select: () => ({
        eq: () => ({
          single: async () => result,
          maybeSingle: async () => result,
        }),
      }),
    };
  };

  const createSessionClient = async () => ({
    auth: {
      getUser: async () => ({ data: { user: state.user } }),
    },
    from,
  });

  return { state, createSessionClient };
});

vi.mock("next/cache", () => ({
  cacheLife: vi.fn(),
}));

vi.mock("@/lib/supabase/server", () => ({
  createSessionClient,
  createClient: createSessionClient,
}));

describe("getDashboardAccess", () => {
  beforeEach(() => {
    state.user = { id: "user-1", email: "a@example.test" };
    state.admin = false;
    state.decision = null;
    state.rsvp = null;
    vi.resetModules();
  });

  it("returns null when signed out", async () => {
    state.user = null;
    const { getDashboardAccess } = await import("../src/lib/dashboard/access");
    await expect(getDashboardAccess()).resolves.toBeNull();
  });

  it("gates non-accepted applicants to the application tab only", async () => {
    state.decision = "pending";
    const { getDashboardAccess } = await import("../src/lib/dashboard/access");
    const access = await getDashboardAccess();
    expect(access?.allowed).toEqual(["application"]);
    expect(access?.accepted).toBe(false);
  });

  it("keeps accepted hackers on the application tab until they RSVP", async () => {
    state.decision = "accepted";
    const { getDashboardAccess } = await import("../src/lib/dashboard/access");
    const access = await getDashboardAccess();
    expect(access?.allowed).toEqual(["application"]);
    expect(access?.accepted).toBe(false);
  });

  it("keeps hackers who declined on the application tab", async () => {
    state.decision = "accepted";
    state.rsvp = "declined";
    const { getDashboardAccess } = await import("../src/lib/dashboard/access");
    const access = await getDashboardAccess();
    expect(access?.allowed).toEqual(["application"]);
  });

  it("gives confirmed hackers the hub without the tabs that open later", async () => {
    state.decision = "accepted";
    state.rsvp = "confirmed";
    const { getDashboardAccess } = await import("../src/lib/dashboard/access");
    const access = await getDashboardAccess();
    expect(access?.allowed).toContain("schedule");
    expect(access?.allowed).not.toContain("checkout");
    expect(access?.allowed).not.toContain("hunt");
    expect(access?.allowed).toContain("profile");
    expect(access?.allowed).toContain("team");
    expect(access?.accepted).toBe(true);
  });

  it("gives admins the full hub even without an accepted application", async () => {
    state.admin = true;
    state.decision = null;
    const { getDashboardAccess } = await import("../src/lib/dashboard/access");
    const access = await getDashboardAccess();
    expect(access?.isAdmin).toBe(true);
    expect(access?.allowed).toContain("checkout");
    expect(access?.allowed).toContain("hunt");
    expect(access?.allowed).toContain("profile");
    expect(access?.allowed.at(-1)).toBe("profile");
    expect(access?.allowed).not.toContain("passport");
  });
});

describe("getAccess", () => {
  beforeEach(() => {
    state.user = { id: "user-1", email: "a@example.test" };
    state.admin = false;
    state.decision = "accepted";
    state.rsvp = null;
    vi.resetModules();
  });

  it("opens every tab only once an accepted hacker confirms", async () => {
    const { getAccess } = await import("../src/lib/dashboard/access");
    const supabase = await createSessionClient();
    expect((await getAccess(supabase as never, "user-1")).allowed).toEqual(["application"]);
    state.rsvp = "confirmed";
    expect((await getAccess(supabase as never, "user-1")).allowed).toContain("schedule");
  });
});
