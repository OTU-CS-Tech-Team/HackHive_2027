/** Shared transparent navbar treatment for year-room and project pages. */
export const MUSEUM_NAVBAR_CSS = `
html, body { background: #050505; }
html [data-navbar-shell] { background: transparent; color: #f5f5f0; }
html [data-navbar-shell]::before {
  content: "";
  position: absolute;
  z-index: -1;
  inset: 0 0 -16px;
  pointer-events: none;
  background: linear-gradient(#000 0%, #000c 55%, #0000 100%);
}
html [data-navbar-shell] :is(a, summary) { color: #f5f5f0; }
html [data-navbar-shell] nav a:hover { color: #c8f542; }
html [data-navbar-shell] :is(a, button, summary):focus-visible { outline: 2px solid #c8f542; outline-offset: 3px; }
html [data-navbar-shell] [data-nav-cta] { border-radius: 999px; background: #c8f542; color: #1a1a10; }
html [data-navbar-shell] [data-mobile-page-navigation] { background: #050505; }
`;
