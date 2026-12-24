// Tiny shared store between DashboardBackgroundManager (owns the sunflower scene)
// and Passport (reveals itself once the camera has zoomed into the flower).
//
// Per-frame zoom progress is NOT in React state: it is written to the CSS variable
// --sunflower-e (0..1) on <html>, so the fade never triggers re-renders.
// Only phase changes (a handful per visit) go through useSyncExternalStore.

export type SunflowerPhase =
  | "off" // no scene (not on the passport tab, or it failed to load): passport shows normally
  | "loading" // scene code is loading: passport stays hidden
  | "idle" // field is showing, waiting for a click on the flower
  | "zooming-in"
  | "zoomed" // passport fully revealed
  | "zooming-out";

interface Controls {
  zoomIn: () => void;
  zoomOut: () => void;
  getPistilClientCenter?: () => { x: number; y: number } | undefined;
  getPistilClientRadius?: () => number | undefined;
}

// Zoom geometry shared by the scene (how far to zoom) and Passport (how small to
// draw the card) so the card always fits inside the flower's center disc.
const DISC_FILL = 1; // disc diameter as a fraction of the smaller view side
const CARD_IN_DISC = 0.92; // card diagonal as a fraction of the disc diameter
const MIN_FIT = 0.75; // never shrink the card below this; the disc grows instead

// While zoomed, a press on empty space further than this from the card zooms back out.
const CLOSE_MARGIN = 30; // CSS px around the card that still counts as "on" it
const INTERACTIVE = 'a,button,input,select,textarea,label,summary,[role="button"],dialog';

let cardDiag = 0; // the card's natural (unscaled) diagonal, CSS px
let cardEl: HTMLElement | null = null;
let anchorEl: HTMLElement | null = null;

let phase: SunflowerPhase = "off";
let controls: Controls | null = null;
let frameCb: (() => void) | null = null;
const listeners = new Set<() => void>();

const subscribe = (listener: () => void): (() => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

const onOutsidePointerDown = (ev: PointerEvent): void => {
  if (phase !== "zoomed" || !cardEl) return;
  // An open popup (QR, missions, socials) owns the click.
  if (document.querySelector("dialog[open]")) return;
  // Real controls elsewhere on the page (sidebar, links) keep their own behaviour.
  if (ev.target instanceof Element && ev.target.closest(INTERACTIVE)) return;
  const r = cardEl.getBoundingClientRect();
  const near =
    ev.clientX >= r.left - CLOSE_MARGIN &&
    ev.clientX <= r.right + CLOSE_MARGIN &&
    ev.clientY >= r.top - CLOSE_MARGIN &&
    ev.clientY <= r.bottom + CLOSE_MARGIN;
  if (!near) controls?.zoomOut();
};

const setPhase = (next: SunflowerPhase): void => {
  if (next === phase) return;
  phase = next;
  // Only listen for outside clicks while the passport is fully open.
  if (next === "zoomed") document.addEventListener("pointerdown", onOutsidePointerDown);
  else document.removeEventListener("pointerdown", onOutsidePointerDown);
  listeners.forEach((l) => l());
};

const setProgress = (eased: number): void => {
  document.documentElement.style.setProperty("--sunflower-e", eased.toFixed(3));
};

export const sunflowerBridge = {
  subscribe,
  getPhase: (): SunflowerPhase => phase,
  /** Passport only renders on the dashboard passport tab, where a scene is always coming. */
  getServerPhase: (): SunflowerPhase => "loading",
  setPhase,
  setProgress,
  /** Passport reports its card element and natural size. */
  registerCard: (el: HTMLElement | null): void => {
    cardEl = el;
  },
  registerAnchor: (el: HTMLElement | null): void => {
    anchorEl = el;
  },
  setCardDiag: (diag: number): void => {
    cardDiag = diag;
  },
  /** Where the zoom should center the flower: the card's center on screen. */
  getCardCenter: (): { x: number; y: number } | null => {
    const el = anchorEl ?? cardEl;
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return r.width ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : null;
  },
  /** On-screen diameter (CSS px) the center disc zooms to. */
  discDiameter: (viewW: number, viewH: number): number =>
    Math.max(DISC_FILL * Math.min(viewW, viewH), cardDiag ? (cardDiag * MIN_FIT) / CARD_IN_DISC : 0),
  /** Scale (<= 1) that makes the card fit inside that disc. */
  cardFit: (viewW: number, viewH: number): number => {
    if (!cardDiag) return 1;
    const disc = Math.max(DISC_FILL * Math.min(viewW, viewH), (cardDiag * MIN_FIT) / CARD_IN_DISC);
    return Math.min(1, (CARD_IN_DISC * disc) / cardDiag);
  },
  register: (next: Controls | null): void => {
    controls = next;
  },
  getPistilClientCenter: (): { x: number; y: number } | null =>
    controls?.getPistilClientCenter?.() ?? null,
  getPistilClientRadius: (): number | null =>
    controls?.getPistilClientRadius?.() ?? null,
  setFrameCallback: (cb: (() => void) | null): void => {
    frameCb = cb;
  },
  frame: (): void => {
    frameCb?.();
  },
  zoomIn: (): void => controls?.zoomIn(),
  zoomOut: (): void => controls?.zoomOut(),
  reset: (): void => {
    controls = null;
    cardEl = null;
    anchorEl = null;
    frameCb = null;
    document.documentElement.style.removeProperty("--sunflower-e");
    setPhase("off");
  },
};