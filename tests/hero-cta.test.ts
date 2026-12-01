import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const getUser = vi.hoisted(() => vi.fn());

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({ auth: { getUser } }),
}));

import { HeroCta, HeroCtaFallback } from "@/components/landing/HeroCta";

describe("hero CTA", () => {
  beforeEach(() => {
    getUser.mockReset();
  });

  it("sends signed-out visitors to signup", async () => {
    getUser.mockResolvedValue({ data: { user: null } });
    const markup = renderToStaticMarkup(await HeroCta());

    expect(markup).toContain('href="/signup"');
    expect(markup).toContain("Apply as a Hacker");
    expect(markup).not.toContain("My Application");
    expect(markup).not.toContain('href="/apply"');
  });

  it("sends signed-out judges, mentors and volunteers through signup with next", async () => {
    getUser.mockResolvedValue({ data: { user: null } });
    const markup = renderToStaticMarkup(await HeroCta());

    expect(markup).toContain('href="/signup?next=/apply/judge"');
    expect(markup).toContain("Apply as a Judge");
    expect(markup).toContain('href="/signup?next=/apply/mentor"');
    expect(markup).toContain("Apply as a Mentor");
    expect(markup).toContain('href="/signup?next=/apply/volunteer"');
    expect(markup).toContain("Apply as a Volunteer");
  });

  it("sends signed-in visitors to their application", async () => {
    getUser.mockResolvedValue({ data: { user: { id: "user-1" } } });
    const markup = renderToStaticMarkup(await HeroCta());

    expect(markup).toContain('href="/apply"');
    expect(markup).toContain("My Application");
    expect(markup).not.toContain("Apply as a Hacker");
    expect(markup).not.toContain('href="/signup');
  });

  it("sends signed-in judges, mentors and volunteers straight to their forms", async () => {
    getUser.mockResolvedValue({ data: { user: { id: "user-1" } } });
    const markup = renderToStaticMarkup(await HeroCta());

    expect(markup).toContain('href="/apply/judge"');
    expect(markup).toContain('href="/apply/mentor"');
    expect(markup).toContain('href="/apply/volunteer"');
  });

  it("orders the pills Judge, Mentor, Volunteer", () => {
    const markup = renderToStaticMarkup(createElement(HeroCtaFallback));
    const judge = markup.indexOf("Apply as a Judge");
    const mentor = markup.indexOf("Apply as a Mentor");
    const volunteer = markup.indexOf("Apply as a Volunteer");

    expect(judge).toBeGreaterThan(markup.indexOf("Apply as a Hacker"));
    expect(judge).toBeLessThan(mentor);
    expect(mentor).toBeLessThan(volunteer);
  });

  it("falls back to the signed-out links while the session resolves", () => {
    const markup = renderToStaticMarkup(createElement(HeroCtaFallback));

    expect(markup).toContain('href="/signup"');
    expect(markup).toContain("Apply as a Hacker");
    expect(markup).toContain('href="/signup?next=/apply/judge"');
    expect(markup).toContain('href="/signup?next=/apply/mentor"');
    expect(markup).toContain('href="/signup?next=/apply/volunteer"');
  });
});
