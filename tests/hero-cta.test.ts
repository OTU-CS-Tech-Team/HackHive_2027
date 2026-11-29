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
    expect(markup).toContain("Apply as a hacker");
    expect(markup).not.toContain("My Application");
    expect(markup).not.toContain('href="/apply"');
  });

  it("sends signed-out mentors and volunteers through signup with next", async () => {
    getUser.mockResolvedValue({ data: { user: null } });
    const markup = renderToStaticMarkup(await HeroCta());

    expect(markup).toContain('href="/signup?next=/apply/mentor"');
    expect(markup).toContain("Apply to be a Mentor");
    expect(markup).toContain('href="/signup?next=/apply/volunteer"');
    expect(markup).toContain("Apply to be a Volunteer");
  });

  it("sends signed-in visitors to their application", async () => {
    getUser.mockResolvedValue({ data: { user: { id: "user-1" } } });
    const markup = renderToStaticMarkup(await HeroCta());

    expect(markup).toContain('href="/apply"');
    expect(markup).toContain("My Application");
    expect(markup).not.toContain("Apply as a hacker");
    expect(markup).not.toContain('href="/signup');
  });

  it("sends signed-in mentors and volunteers straight to their forms", async () => {
    getUser.mockResolvedValue({ data: { user: { id: "user-1" } } });
    const markup = renderToStaticMarkup(await HeroCta());

    expect(markup).toContain('href="/apply/mentor"');
    expect(markup).toContain('href="/apply/volunteer"');
  });

  it("falls back to the signed-out links while the session resolves", () => {
    const markup = renderToStaticMarkup(createElement(HeroCtaFallback));

    expect(markup).toContain('href="/signup"');
    expect(markup).toContain("Apply as a hacker");
    expect(markup).toContain('href="/signup?next=/apply/mentor"');
    expect(markup).toContain('href="/signup?next=/apply/volunteer"');
  });
});
