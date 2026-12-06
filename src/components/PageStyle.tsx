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
// Dashboard has no data-chapter, so :not([data-chapter]) keeps the glass visible.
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
