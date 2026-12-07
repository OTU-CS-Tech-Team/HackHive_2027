import { describe, expect, it } from "vitest";
import { DASHBOARD_NAV_SKY_CSS, TRANSPARENT_NAVBAR_CSS } from "@/components/PageStyle";

describe("dashboard navbar sky glass", () => {
  it("keeps the frosted sky strip for homepage meadow / Schedule", () => {
    expect(TRANSPARENT_NAVBAR_CSS).toContain("backdrop-filter: blur(14px)");
    expect(TRANSPARENT_NAVBAR_CSS).toContain('[data-chapter="hero"]');
    expect(TRANSPARENT_NAVBAR_CSS).toContain(":not([data-chapter])");
  });

  it("suppresses the frosted strip on dashboard unless data-nav-sky is on", () => {
    expect(DASHBOARD_NAV_SKY_CSS).toContain('html:not([data-nav-sky="on"])');
    expect(DASHBOARD_NAV_SKY_CSS).toContain("[data-navbar-shell]::before");
    expect(DASHBOARD_NAV_SKY_CSS).toContain("content: none");
    expect(DASHBOARD_NAV_SKY_CSS).toContain("backdrop-filter: none");
  });
});
