"use client";

// Page-wide CSS that should only apply while its page is showing. With cacheComponents,
// Next keeps pages you leave mounted but hidden (<Activity>), so a rule like
// html:has([data-x]) in globals.css keeps matching the hidden page's DOM. This sheet
// is switched off while its page is hidden. See "Global styles" in
// node_modules/next/dist/docs/01-app/02-guides/preserving-ui-state.md.
export function PageStyle({ css }: { css: string }) {
  return (
    <style
      ref={(style) => {
        if (!style) return;
        style.media = "";
        return () => {
          style.media = "not all";
        };
      }}
    >
      {css}
    </style>
  );
}

// The apply and admin pages have their own sidebar nav, so the site bar steps aside on desktop.
export function HideSiteNavbar() {
  return <PageStyle css="@media (min-width: 768px) { [data-navbar-shell] { display: none; } }" />;
}

// Transparent navbar with gradient/blur overlay. Used on pages where the navbar
// should blend into a full-bleed background (homepage meadow, dashboard waterfall).
// On the homepage, the sky glass only shows for data-chapter "hero" (or none yet
// before NavbarChapters runs); later chapters hang links on the honey tag instead.
// Dashboard has no data-chapter, so :not([data-chapter]) keeps the glass visible —
// pair with DASHBOARD_NAV_SKY_CSS so non-Schedule tabs can opt out (see that export).
export const TRANSPARENT_NAVBAR_CSS = `
html [data-navbar-shell] { background: transparent; }
html [data-navbar-shell]:is(:not([data-chapter]), [data-chapter="hero"])::before {
  content: "";
  position: absolute;
  z-index: -1;
  inset: 0;
  pointer-events: none;
  background: linear-gradient(to bottom, rgba(226, 242, 248, 0.78) 0%, rgba(226, 242, 248, 0.42) 46%, rgba(226, 242, 248, 0) 100%);
  -webkit-backdrop-filter: blur(14px) saturate(1.2);
  backdrop-filter: blur(14px) saturate(1.2);
  -webkit-mask-image: linear-gradient(to bottom, #000 0%, #000 58%, transparent 100%);
  mask-image: linear-gradient(to bottom, #000 0%, #000 58%, transparent 100%);
}`;

// Dashboard-only: the sky glass blurs whatever sits under the bar. That looks right
// over waterfall-top (Schedule) and the homepage meadow, but over darker/busier
// dashboard backdrops (hunt map, PCB, prize wall, team valley, …) it reads as a
// hazy dark strip. Keep the glass off unless Schedule sets data-nav-sky="on".
// Lives in its own PageStyle sheet so homepage Activity caches don't keep matching.
export const DASHBOARD_NAV_SKY_CSS = `
@keyframes dashboard-navbar-bleed-in {
  from { opacity: 0; }
  to { opacity: 1; }
}

html:not([data-nav-sky="on"]) [data-navbar-shell]::before {
  content: none;
  -webkit-backdrop-filter: none;
  backdrop-filter: none;
}

html[data-nav-sky="on"] [data-navbar-shell]::before {
  content: "";
  background: linear-gradient(
    to bottom,
    rgba(255, 255, 255, 1) 0%,
    rgba(255, 255, 255, 0.05) 100%
  );
  -webkit-backdrop-filter: blur(14px) saturate(1.08);
  backdrop-filter: blur(14px) saturate(1.08);
  -webkit-mask-image: none;
  mask-image: none;
  animation: dashboard-navbar-bleed-in 700ms ease-out both;
  transform-origin: top;
}`;
