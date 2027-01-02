/**
 * sunflower-scene.ts
 * ---------------------------------------------------------------------------
 * A low-res (pixelated) sunflower field with a centered, spotlit main flower.
 *
 *  - Field is lit much more than the reference (ambient floor ~0.58).
 *  - Only the main flower has a yellow pistil; field flowers have plain dark centers.
 *  - ONLY the main flower is "3D": its stem bends, its head is a real 3D
 *    rotated/perspective-projected object (petals curl, disc domes), and it
 *    leans toward the cursor.
 *  - Click near the main flower -> camera zooms into it -> passport hook fires.
 *
 * No dependencies. Usage:
 *
 *   import { createSunflowerScene } from "./sunflower-scene";
 *   const scene = createSunflowerScene(document.getElementById("hero")!, {
 *     hooks: { onZoomComplete: (ctx) => { ...mount passport into ctx.mount... } },
 *   });
 */

// ───────────────────────────────────────────────────────────────────────────
// PASSPORT CONNECTION POINTS  (search for "CONNECTION POINT" in this file)
// ───────────────────────────────────────────────────────────────────────────
//  [1] hooks.onZoomStart()          – click accepted, zoom begins
//  [2] hooks.onZoomProgress(e)      – eased 0..1 every frame while zooming
//                                     (drive passport fade/slide-in here)
//  [3] hooks.onZoomComplete(ctx)    – zoom finished; render passport into
//                                     ctx.mount, anchor it with ctx.flowerRect
//  [4] scene.passportMount          – the overlay <div> the passport lives in
//  [5] scene.zoomOut()              – call this from the passport's close/back
//  [6] hooks.onZoomOutStart/Complete + DOM events (see PassportEventName)
//  [7] data-state on the container  – "idle" | "zooming-in" | "zoomed" |
//                                     "zooming-out" (style the passport via CSS)
// ───────────────────────────────────────────────────────────────────────────

export type SceneState = "idle" | "zooming-in" | "zoomed" | "zooming-out";

export type PassportEventName =
  | "sunflower:zoom-start"
  | "sunflower:zoomed"
  | "sunflower:zoom-out-start"
  | "sunflower:zoom-out-complete";

export interface FlowerRect {
  /** Center of the flower head, CSS px relative to the container. */
  cx: number;
  cy: number;
  /** Approx. radius of the whole head (petals included), CSS px. */
  radius: number;
  /** Radius of the dark center disc (where the passport sits), CSS px. */
  disc: number;
}

export interface PassportContext {
  /** Empty overlay element, sized to the scene. Render the passport into it. */
  mount: HTMLElement;
  /** Where the flower head sits on screen right now (for anchoring). */
  flowerRect: FlowerRect;
  /** Return to the field view. */
  zoomOut: () => void;
}

export interface PassportHooks {
  /** First frame has been drawn (use it to fade the canvas in). */ onReady?: () => void;
  /** [1] */ onZoomStart?: () => void;
  /** [2] */ onZoomProgress?: (eased: number) => void;
  /** [3] */ onZoomComplete?: (ctx: PassportContext) => void;
  /** [6] */ onZoomOutStart?: () => void;
  /** [6] */ onZoomOutComplete?: () => void;
  onFrame?: () => void;
}

export interface SunflowerOptions {
  /** Canvas pixels per scene pixel. 1 = original chunky look, 4/3 = one step finer (default), 2 = much finer. */
  resolution?: number;
  /** Internal (low-res) canvas width. Default 384. */
  width?: number;
  /** Internal (low-res) canvas height. Default 216. */
  height?: number;
  /** Seed for the field layout. Default 7. */
  seed?: number;
  /** Zoom duration in ms. Default 1400. */
  zoomMs?: number;
  /** Fraction of the smaller view side the dark center disc fills when zoomed (if zoomDiscPx isn't given). Default 0.94. */
  discFill?: number;
  /** Final on-screen diameter (CSS px) of the center disc once zoomed. Receives the view size. */
  zoomDiscPx?: (viewWidth: number, viewHeight: number) => number;
  /** Client-px point the disc ends up centered on (e.g. the passport card's center). Default: view center. */
  zoomAnchor?: () => { x: number; y: number } | null;
  /** Click radius around the head, in head-radii. Default 5. */
  clickRadius?: number;
  /** Hint under the main flower. Pass false to hide it. Default "Click/Tap to Open Badge". */
  hint?: string | false;
  /**
   * "canvas" (default): only the canvas listens for pointer events.
   * "window": listen on window, so a fixed pointer-events:none background that
   * sits behind the page still gets hover + click. Clicks on links, buttons,
   * inputs and dialogs are ignored in this mode.
   */
  pointerTarget?: "canvas" | "window";
  /** Allow the flower to be clicked/keyboard-zoomed. Default true. */
  zoomEnabled?: boolean;
  /** "natural": canvas keeps 16:9 at its width. "cover": fills the container, cropping. Default: cover for window mode. */
  fit?: "natural" | "cover";
  hooks?: PassportHooks;
}

export interface SunflowerScene {
  readonly state: SceneState;
  /** [4] */ readonly passportMount: HTMLElement;
  getFlowerClientCenter(): { x: number; y: number };
  getPistilClientCenter(): { x: number; y: number };
  getPistilClientRadius(): number;
  zoomIn(): void;
  /** [5] */ zoomOut(): void;
  setZoomEnabled(enabled: boolean): void;
  destroy(): void;
}

// ───────────────────────────────────────────────────────────────────────────
// helpers
// ───────────────────────────────────────────────────────────────────────────

type RGB = [number, number, number];
interface Vec3 { x: number; y: number; z: number }
interface Pt { x: number; y: number }

const TAU = Math.PI * 2;
const clamp = (v: number, a: number, b: number): number => Math.min(b, Math.max(a, v));
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
const easeInOutCubic = (t: number): number =>
  t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

function mulberry32(seed: number): () => number {
  let s = seed | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const rgba = (c: RGB, k = 1, a = 1): string =>
  `rgba(${Math.round(clamp(c[0] * k, 0, 255))},${Math.round(clamp(c[1] * k, 0, 255))},${Math.round(
    clamp(c[2] * k, 0, 255),
  )},${a})`;

const PAL = {
  petal: [255, 206, 28] as RGB,
  petalEdge: [222, 126, 10] as RGB,
  disc: [48, 25, 9] as RGB,
  discHi: [112, 62, 20] as RGB,
  discRim: [128, 70, 18] as RGB,
  pistil: [255, 224, 72] as RGB,
  stem: [40, 98, 46] as RGB,
  stemHi: [96, 160, 78] as RGB,
  leaf: [34, 84, 42] as RGB,
  leafHi: [82, 142, 68] as RGB,
  skyTop: [24, 30, 56] as RGB,
  skyLow: [128, 98, 108] as RGB,
  tree: [12, 20, 20] as RGB,
  ground: [18, 44, 26] as RGB,
};
// 3x5 pixel glyphs for the hint label (uppercase only).
// If you change the hint text to use other letters, add their glyphs here.
const GLYPHQ: Record<string, string[]> = {
  A: [".#.", "#.#", "###", "#.#", "#.#"],
  B: ["##.", "#.#", "##.", "#.#", "##."],
  C: ["###", "#..", "#..", "#..", "###"],
  D: ["##.", "#.#", "#.#", "#.#", "##."],
  E: ["###", "#..", "###", "#..", "###"],
  G: ["###", "#..", "#.#", "#.#", "###"],
  I: ["###", ".#.", ".#.", ".#.", "###"],
  K: ["#.#", "#.#", "##.", "#.#", "#.#"],
  L: ["#..", "#..", "#..", "#..", "###"],
  N: ["#.#", "###", "###", "#.#", "#.#"],
  O: ["###", "#.#", "#.#", "#.#", "###"],
  P: ["###", "#.#", "###", "#..", "#.."],
  T: ["###", ".#.", ".#.", ".#.", ".#."],
  "/": ["..#", "..#", ".#.", "#..", "#.."],
  " ": ["..", "..", "..", "..", ".."],
};
const glyphOf = (ch: string): string[] => GLYPHQ[ch] ?? GLYPHQ[" "];
const lineW = (s: string): number =>
  Array.from(s).reduce((w, ch, i) => w + glyphOf(ch)[0].length + (i ? 1 : 0), 0);
// ───────────────────────────────────────────────────────────────────────────
// scene
// ───────────────────────────────────────────────────────────────────────────

interface FieldFlower {
  x: number; y: number; r: number;
  phase: number; rot: number; squash: number; side: 1 | -1;
}
interface Cloud { x: number; y: number; w: number; h: number; speed: number }
interface Mote { u: number; y: number; speed: number; phase: number }

export function createSunflowerScene(
  container: HTMLElement,
  options: SunflowerOptions = {},
): SunflowerScene {
  const W = options.width ?? 384;
  const H = options.height ?? 216;
  const RES = options.resolution ?? 4 / 3;
  const HINT_PX = 1; // canvas px per hint pixel: 1 = current size, 2 = double, 3 = triple
  const HQ = HINT_PX / RES; // that, in scene px
  const CW = Math.round(W * RES);
  const CH = Math.round(H * RES);

  
  const snap = (v: number): number => Math.round(v * RES) / RES; // align to the canvas pixel grid
  const zoomMs = options.zoomMs ?? 1400;
  const discFill = options.discFill ?? 0.94;
  const clickRadius = options.clickRadius ?? 6;
  let zoomEnabled = options.zoomEnabled ?? true;
  const hooks: PassportHooks = options.hooks ?? {};
  const pointerOnWindow = options.pointerTarget === "window";
  const fit = options.fit ?? (pointerOnWindow ? "cover" : "natural");
  const UI_SELECTOR = 'a,button,input,select,textarea,dialog,[role="button"],[role="dialog"]';
  const rng = mulberry32(options.seed ?? 7);
  const reduceMotion =
    typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
  const motion = reduceMotion ? 0.3 : 1;

  // ── DOM ──────────────────────────────────────────────────────────────────
  if (getComputedStyle(container).position === "static") container.style.position = "relative";
  container.dataset.state = "idle";

  const canvas = document.createElement("canvas");
  canvas.width = CW;
  canvas.height = CH;
  canvas.style.cssText =
    fit === "cover"
      ? "display:block;width:100%;height:100%;object-fit:cover;image-rendering:pixelated;"
      : "display:block;width:100%;height:auto;image-rendering:pixelated;touch-action:manipulation;";
  canvas.setAttribute("role", "img");
  canvas.setAttribute("aria-label", "A glowing sunflower in a field. Click it to open the passport.");
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("2D canvas not supported");
  const g: CanvasRenderingContext2D = ctx;
  g.imageSmoothingEnabled = false;

  // [4] CONNECTION POINT — overlay the passport renders into.
  const passportMount = document.createElement("div");
  passportMount.className = "sunflower-passport-mount";
  passportMount.style.cssText = "position:absolute;inset:0;pointer-events:none;";
  passportMount.dataset.state = "idle";

  container.append(canvas, passportMount);

  // ── layout constants ─────────────────────────────────────────────────────
  const cx = W / 2;
  const horizon = H * 0.3;
  const R = H * 0.085; // main head radius (disc + petals scale from this)
  const headBaseY = H * 0.4;
  const PETAL_REACH = 1.8; // head radius multiple incl. petals
  const DISC_RADIUS = 0.62; // center disc radius, in head radii
  const pistilDiscWorldR = DISC_RADIUS * R;
  // ── state ────────────────────────────────────────────────────────────────
  let state: SceneState = "idle";
  let zoomRaw = 0; // 0..1 linear
  let zoomDir = 0; // +1 in, -1 out, 0 idle
  let parX = 0, parY = 0; // pointer target -1..1
  let parXs = 0, parYs = 0; // smoothed
  let hover = 0, hoverTarget = 0;
  let headX = cx, headY = headBaseY; // live head center (world px)
  let pistilWorldX = headX, pistilWorldY = headY;
  let stemMidWorldX = cx;
  let stemMidWorldY = (H + 8 + headBaseY) / 2;

  let raf = 0;
  let last = performance.now();
  let destroyed = false;
  let readyFired = false;

  const setState = (s: SceneState): void => {
    state = s;
    container.dataset.state = s;
    passportMount.dataset.state = s;
  };
  const emit = (name: PassportEventName): void => {
    container.dispatchEvent(new CustomEvent(name, { bubbles: true }));
  };

  // ── static content ───────────────────────────────────────────────────────
  const clouds: Cloud[] = Array.from({ length: 9 }, () => ({
    x: rng() * W, y: rng() * horizon * 0.8, w: 60 + rng() * 90, h: 10 + rng() * 14,
    speed: 0.6 + rng() * 1.2,
  }));

  const treeline: number[] = Array.from({ length: W + 1 }, (_, x) =>
    4 + Math.sin(x * 0.13) * 2.5 + Math.sin(x * 0.41 + 2) * 2 + Math.sin(x * 0.9) * 1.2,
  );

  const field: FieldFlower[] = [];
  const ROWS = 15;
  for (let i = 0; i < ROWS; i++) {
    const t = (i + 1) / ROWS;
    const y = horizon + 6 + Math.pow(t, 1.65) * (H - horizon + 6);
    const r = 1.4 + Math.pow(t, 1.5) * 17;
    const spacing = r * 2.25;
    const count = Math.ceil(W / spacing) + 3;
    for (let j = 0; j < count; j++) {
      const x = (j - 1 + rng() * 0.8) * spacing;
      const yy = y + (rng() - 0.5) * r * 0.8;
      // keep a clearing around the main flower's stem and head
      if (yy > headBaseY - R && Math.abs(x - cx) < r * 1.5 + R * 1.6) continue;
      field.push({
        x, y: yy, r: r * (0.85 + rng() * 0.3), phase: rng() * TAU,
        rot: (rng() - 0.5) * 0.9, squash: 0.55 + rng() * 0.45, side: rng() > 0.5 ? 1 : -1,
      });
    }
  }
  field.sort((a, b) => a.y - b.y);

  const motes: Mote[] = Array.from({ length: 40 }, () => ({
    u: rng() * 2 - 1, y: rng() * H * 0.85, speed: 2 + rng() * 5, phase: rng() * TAU,
  }));

  // spotlight beam is static -> pre-render once
  const BEAM_TOP = 14, BEAM_BOT = 84, BEAM_GROUND = H * 0.9;
  const beam = (() => {
    const c = document.createElement("canvas");
    c.width = CW; c.height = CH;
    const b = c.getContext("2d")!;
    b.scale(RES, RES);
    b.beginPath();
    b.moveTo(cx - BEAM_TOP, 0); b.lineTo(cx + BEAM_TOP, 0);
    b.lineTo(cx + BEAM_BOT, BEAM_GROUND); b.lineTo(cx - BEAM_BOT, BEAM_GROUND);
    b.closePath();
    b.save(); b.clip();
    const hg = b.createLinearGradient(cx - BEAM_BOT, 0, cx + BEAM_BOT, 0);
    hg.addColorStop(0, "rgba(255,236,170,0)");
    hg.addColorStop(0.5, "rgba(255,236,170,0.6)");
    hg.addColorStop(1, "rgba(255,236,170,0)");
    b.fillStyle = hg; b.fillRect(0, 0, W, H);
    b.restore();
    b.globalCompositeOperation = "destination-in";
    const vg = b.createLinearGradient(0, 0, 0, BEAM_GROUND);
    vg.addColorStop(0, "rgba(0,0,0,1)");
    vg.addColorStop(0.7, "rgba(0,0,0,0.5)");
    vg.addColorStop(1, "rgba(0,0,0,0.25)");
    b.fillStyle = vg; b.fillRect(0, 0, W, H);
    b.globalCompositeOperation = "lighter";
    b.save();
    b.translate(cx, H * 0.9); b.scale(1, 0.3);
    const pg = b.createRadialGradient(0, 0, 2, 0, 0, W * 0.24);
    pg.addColorStop(0, "rgba(255,230,150,0.5)");
    pg.addColorStop(1, "rgba(255,230,150,0)");
    b.fillStyle = pg; b.fillRect(-W, -W, W * 2, W * 2);
    b.restore();
    return c;
  })();

  // ── lighting ─────────────────────────────────────────────────────────────
  /** Much brighter ambient than the reference: floor 0.58, beam adds up to +0.42. */
  const lightAt = (x: number, y: number): number => {
    const dx = (x - cx) / (W * 0.16);
    const beamLight = Math.exp(-dx * dx);
    const depth = clamp((y - horizon) / (H - horizon), 0, 1);
    return 0.58 + 0.42 * beamLight * (0.7 + 0.3 * depth);
  };

  // ── background ───────────────────────────────────────────────────────────
  function drawSky(time: number): void {
    const sg = g.createLinearGradient(0, 0, 0, horizon + 8);
    sg.addColorStop(0, rgba(PAL.skyTop));
    sg.addColorStop(1, rgba(PAL.skyLow));
    g.fillStyle = sg;
    g.fillRect(0, 0, W, horizon + 10);

    for (const c of clouds) {
      const x = ((c.x + time * c.speed * motion) % (W + c.w * 2)) - c.w;
      g.fillStyle = "rgba(30,34,52,0.5)";
      for (let i = 0; i < 4; i++) {
        g.beginPath();
        g.ellipse(x + (i - 1.5) * c.w * 0.28, c.y + Math.sin(i * 1.7) * 2, c.w * 0.3, c.h * 0.5, 0, 0, TAU);
        g.fill();
      }
    }

    // warm gap in the clouds where the spotlight originates
    g.save();
    g.globalCompositeOperation = "lighter";
    const gl = g.createRadialGradient(cx, 0, 2, cx, 0, 110);
    gl.addColorStop(0, "rgba(255,232,170,0.7)");
    gl.addColorStop(1, "rgba(255,232,170,0)");
    g.fillStyle = gl;
    g.fillRect(0, 0, W, horizon + 10);
    g.restore();
  }

  function drawTreeline(): void {
    g.fillStyle = rgba(PAL.tree);
    g.beginPath();
    g.moveTo(0, horizon + 10);
    for (let x = 0; x <= W; x++) g.lineTo(x, horizon - treeline[x] + 4);
    g.lineTo(W, horizon + 10);
    g.closePath();
    g.fill();
  }

  function drawGround(): void {
    const gg = g.createLinearGradient(0, horizon, 0, H);
    gg.addColorStop(0, rgba(PAL.ground, 0.9));
    gg.addColorStop(1, rgba(PAL.ground, 0.55));
    g.fillStyle = gg;
    g.fillRect(0, horizon + 4, W, H - horizon);
  }

  // ── field flowers (flat, cheap, 2D) ──────────────────────────────────────
  function drawFieldFlower(f: FieldFlower, time: number): void {
    const lit = lightAt(f.x, f.y);
    const sway = Math.sin(time * 0.8 + f.phase) * f.r * 0.06 * motion;
    const hx = f.x + sway;
    const hy = f.y;
    const r = f.r;

    if (r < 2.4) {
      g.fillStyle = rgba(PAL.petal, lit * 0.85);
      g.fillRect(hx - r, hy - r * 0.5, r * 2, r);
      g.fillStyle = rgba(PAL.disc, lit);
      g.fillRect(hx - r * 0.4, hy - r * 0.25, r * 0.8, r * 0.5);
      return;
    }

    g.strokeStyle = rgba(PAL.stem, lit * 0.85);
    g.lineWidth = Math.max(1, r * 0.16);
    g.beginPath();
    g.moveTo(hx, hy);
    g.lineTo(f.x - sway * 0.3, hy + r * 2.8);
    g.stroke();

    if (r > 5) {
      g.fillStyle = rgba(PAL.leaf, lit);
      g.beginPath();
      g.ellipse(hx + f.side * r * 0.75, hy + r * 1.7, r * 0.7, r * 0.24, f.side * -0.5, 0, TAU);
      g.fill();
    }

    g.save();
    g.translate(hx, hy);
    g.rotate(f.rot);
    g.scale(1, f.squash);
    const n = r > 7 ? 14 : 9;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU;
      g.fillStyle = rgba(i % 2 ? PAL.petal : PAL.petalEdge, lit);
      g.beginPath();
      g.ellipse(Math.cos(a) * r * 0.78, Math.sin(a) * r * 0.78, r * 0.42, r * 0.17, a, 0, TAU);
      g.fill();
    }
    g.fillStyle = rgba(PAL.disc, lit);
    g.beginPath();
    g.arc(0, 0, r * 0.56, 0, TAU);
    g.fill();
    g.restore();
  }

  // ── spotlight + dust ─────────────────────────────────────────────────────
  function drawBeam(time: number): void {
    const flicker = 0.9 + Math.sin(time * 1.3) * 0.05 + Math.sin(time * 3.1) * 0.03;
    g.save();
    g.globalCompositeOperation = "lighter";
    g.globalAlpha = clamp(flicker + hover * 0.12, 0, 1);
    g.drawImage(beam, 0, 0, W, H);
    g.globalAlpha = 1;
    for (const m of motes) {
      const y = (m.y - time * m.speed * motion + H * 4) % (H * 0.85);
      const half = lerp(BEAM_TOP, BEAM_BOT, y / BEAM_GROUND);
      const x = cx + m.u * half * 0.9 + Math.sin(time * 0.7 + m.phase) * 2 * motion;
      g.fillStyle = `rgba(255,240,190,${0.25 + 0.25 * Math.sin(time * 2 + m.phase)})`;
      g.fillRect(snap(x), snap(y), HQ, HQ);
    }
    g.restore();
  }

  // ── MAIN FLOWER (the only 3D element) ────────────────────────────────────
  const F = 5; // perspective focal length (in head radii)

  function rot(p: Vec3, yaw: number, pitch: number): Vec3 {
    const cy = Math.cos(yaw), sy = Math.sin(yaw);
    const x = p.x * cy + p.z * sy;
    const z1 = -p.x * sy + p.z * cy;
    const cp = Math.cos(pitch), sp = Math.sin(pitch);
    return { x, y: p.y * cp - z1 * sp, z: p.y * sp + z1 * cp };
  }

  function quad(p0: Pt, p1: Pt, p2: Pt, t: number): Pt {
    const u = 1 - t;
    return {
      x: u * u * p0.x + 2 * u * t * p1.x + t * t * p2.x,
      y: u * u * p0.y + 2 * u * t * p1.y + t * t * p2.y,
    };
  }

  function drawLeaf(base: Pt, dir: 1 | -1, len: number, ang: number): void {
    const tip: Pt = { x: base.x + dir * Math.cos(ang) * len, y: base.y - Math.sin(ang) * len + len * 0.18 };
    const mid: Pt = { x: (base.x + tip.x) / 2, y: (base.y + tip.y) / 2 };
    const dx = tip.x - base.x, dy = tip.y - base.y;
    const d = Math.hypot(dx, dy) || 1;
    const w = len * 0.28;
    const nx = (-dy / d) * w, ny = (dx / d) * w;
    g.fillStyle = rgba(PAL.leaf);
    g.beginPath();
    g.moveTo(base.x, base.y);
    g.quadraticCurveTo(mid.x + nx, mid.y + ny, tip.x, tip.y);
    g.quadraticCurveTo(mid.x - nx, mid.y - ny, base.x, base.y);
    g.fill();
    // lit half (upper side) + midrib
    g.fillStyle = rgba(PAL.leafHi, 1, 0.55);
    g.beginPath();
    g.moveTo(base.x, base.y);
    g.quadraticCurveTo(mid.x - nx, mid.y - ny, tip.x, tip.y);
    g.lineTo(mid.x, mid.y);
    g.closePath();
    g.fill();
    g.strokeStyle = rgba(PAL.leafHi, 1, 0.8);
    g.lineWidth = 0.7;
    g.beginPath();
    g.moveTo(base.x, base.y);
    g.lineTo(tip.x, tip.y);
    g.stroke();
  }

  interface PetalDraw { tipZ: number; pts: Pt[]; base: Pt; tip: Pt; shade: number }

  function drawMainFlower(time: number): void {
    // smooth pointer-follow
    parXs += (parX - parXs) * 0.06;
    parYs += (parY - parYs) * 0.06;

    // while zoomed the head holds nearly still so the passport sits steadily on the disc
    const calm = 1 - 0.85 * easeInOutCubic(zoomRaw);
    const sway = (Math.sin(time * 0.9) * 0.5 + Math.sin(time * 1.7 + 1.3) * 0.15) * motion * calm;
    const bendX = (sway * 0.55 + parXs * 0.9 * calm) * R;
    headX = cx + bendX;
    headY = headBaseY + Math.abs(bendX) * 0.12;

    // stem: quadratic bezier, stiff at the base, bendy at the top
    const p0: Pt = { x: cx, y: H + 8 };
    const p1: Pt = { x: cx - bendX * 0.1, y: lerp(p0.y, headY, 0.55) };
    const p2: Pt = { x: headX, y: headY + R * 0.25 };
    const stemMid = quad(p0, p1, p2, 0.5);
    stemMidWorldX = stemMid.x;
    stemMidWorldY = stemMid.y = 300;

    // head orientation follows stem tangent + cursor
    const tangent = Math.atan2(p2.x - p1.x, p1.y - p2.y);
    const yaw = tangent * 1.4 + (parXs * 0.35 + sway * 0.12) * calm;
    const pitch = (0.1 - parYs * 0.3 + Math.sin(time * 0.7) * 0.05 * motion) * calm;

    // leaves (behind stem)
    const leafSpec: Array<{ t: number; dir: 1 | -1; len: number; ang: number }> = [
      { t: 0.3, dir: -1, len: R * 2.0, ang: 0.55 },
      { t: 0.5, dir: 1, len: R * 1.8, ang: 0.65 },
      { t: 0.72, dir: -1, len: R * 1.4, ang: 0.8 },
    ];
    leafSpec.forEach((l, i) => {
      const base = quad(p0, p1, p2, l.t);
      drawLeaf(base, l.dir, l.len, l.ang + Math.sin(time * 1.1 + i * 2) * 0.08 * motion + yaw * 0.1 * l.dir);
    });

    // stem
    g.lineCap = "round";
    g.strokeStyle = rgba(PAL.stem);
    g.lineWidth = 3.2;
    g.beginPath();
    g.moveTo(p0.x, p0.y);
    g.quadraticCurveTo(p1.x, p1.y, p2.x, p2.y);
    g.stroke();
    g.strokeStyle = rgba(PAL.stemHi, 1, 0.8);
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(p0.x - 0.8, p0.y);
    g.quadraticCurveTo(p1.x - 0.8, p1.y, p2.x - 0.8, p2.y);
    g.stroke();
    g.lineCap = "butt";

    // projection of a head-local point
    const proj = (p: Vec3): Pt & { z: number } => {
      const r = rot(p, yaw, pitch);
      const s = F / (F - r.z);
      return { x: headX + r.x * R * s, y: headY + r.y * R * s, z: r.z };
    };
    const polyPath = (pts: Pt[]): void => {
      g.beginPath();
      g.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i++) g.lineTo(pts[i].x, pts[i].y);
      g.closePath();
    };

    // green back-plate so the field never shows through petal gaps
    const back: Pt[] = [];
    for (let i = 0; i < 20; i++) {
      const a = (i / 20) * TAU;
      back.push(proj({ x: Math.cos(a) * 0.8, y: Math.sin(a) * 0.8, z: -0.14 }));
    }
    g.fillStyle = rgba(PAL.leaf);
    polyPath(back);
    g.fill();

    // petals (two rings, real 3D, curl backward at the tips)
    const petals: PetalDraw[] = [];
    for (let ring = 0; ring < 2; ring++) {
      const n = 18;
      const len = ring === 0 ? PETAL_REACH : 1.58;
      const curl = ring === 0 ? -0.42 : -0.18;
      const width = ring === 0 ? 0.3 : 0.28;
      for (let i = 0; i < n; i++) {
        const a = ((i + ring * 0.5) / n) * TAU;
        const c = Math.cos(a), s = Math.sin(a);
        const rip = Math.sin(time * 2.2 + a * 2) * 0.06 * motion;
        const r0 = 0.5, rm = (r0 + len) / 2;
        const bl = proj({ x: c * r0 - s * width * 0.45, y: s * r0 + c * width * 0.45, z: 0.05 });
        const br = proj({ x: c * r0 + s * width * 0.45, y: s * r0 - c * width * 0.45, z: 0.05 });
        const ml = proj({ x: c * rm - s * width, y: s * rm + c * width, z: 0.05 + curl * 0.35 + rip });
        const mr = proj({ x: c * rm + s * width, y: s * rm - c * width, z: 0.05 + curl * 0.35 + rip });
        const tipLocal: Vec3 = { x: c * len, y: s * len, z: curl + rip };
        const tip = proj(tipLocal);
        const tipRot = rot(tipLocal, yaw, pitch);
        // light from above-front: higher + more camera-facing petals are brighter
        const shade = clamp(0.8 - (tipRot.y / len) * 0.22 + tipRot.z * 0.12 + (ring ? 0.08 : 0), 0.55, 1.15);
        petals.push({
          tipZ: tip.z,
          pts: [bl, ml, tip, mr, br],
          base: { x: (bl.x + br.x) / 2, y: (bl.y + br.y) / 2 },
          tip,
          shade,
        });
      }
    }
    petals.sort((a, b) => a.tipZ - b.tipZ);

    const paintPetal = (p: PetalDraw): void => {
      const grad = g.createLinearGradient(p.base.x, p.base.y, p.tip.x, p.tip.y);
      grad.addColorStop(0, rgba(PAL.petalEdge, p.shade));
      grad.addColorStop(1, rgba(PAL.petal, p.shade));
      g.fillStyle = grad;
      polyPath(p.pts);
      g.fill();
      g.strokeStyle = rgba(PAL.petalEdge, p.shade * 0.6);
      g.lineWidth = 0.6;
      g.stroke();
      g.strokeStyle = rgba(PAL.petal, 1.1, 0.25);
      g.beginPath();
      g.moveTo(p.base.x, p.base.y);
      g.lineTo(p.tip.x, p.tip.y);
      g.stroke();
    };

    const backPetals = petals.filter((p) => p.tipZ < 0.05);
    const frontPetals = petals.filter((p) => p.tipZ >= 0.05);
    backPetals.forEach(paintPetal);

    // disc (domed) + seeds + yellow pistil
    const rim: Pt[] = [];
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * TAU;
      rim.push(proj({ x: Math.cos(a) * 0.62, y: Math.sin(a) * 0.62, z: 0.16 }));
    }
    const dome = proj({ x: 0, y: 0, z: 0.32 });
    pistilWorldX = dome.x;
    pistilWorldY = dome.y;
    const dg = g.createRadialGradient(dome.x - R * 0.12, dome.y - R * 0.14, 0, dome.x, dome.y, R * 0.75);
    dg.addColorStop(0, rgba(PAL.discHi));
    dg.addColorStop(1, rgba(PAL.disc));
    g.fillStyle = dg;
    polyPath(rim);
    g.fill();

    const SEEDS = 70;
    for (let i = 0; i < SEEDS; i++) {
      const rr = 0.6 * Math.sqrt((i + 0.5) / SEEDS);
      const th = i * 2.39996;
      const h = 0.16 + 0.16 * (1 - (rr / 0.62) * (rr / 0.62));
      const p = proj({ x: Math.cos(th) * rr, y: Math.sin(th) * rr, z: h });
      const yellow = i < 10;
      g.fillStyle = yellow
        ? rgba(PAL.pistil)
        : rr > 0.45
          ? rgba(PAL.discRim, 0.9)
          : i % 2
            ? rgba(PAL.discHi, 0.8)
            : rgba(PAL.disc, 1.4);
      const sz = (yellow ? 2 : 1) / RES;
      g.fillRect(snap(p.x - sz / 2), snap(p.y - sz / 2), sz, sz);
    }
    // soft yellow glow in the pistil
    g.save();
    g.globalCompositeOperation = "lighter";
    const pgl = g.createRadialGradient(dome.x, dome.y, 0, dome.x, dome.y, R * 0.3);
    pgl.addColorStop(0, "rgba(255,214,60,0.45)");
    pgl.addColorStop(1, "rgba(255,214,60,0)");
    g.fillStyle = pgl;
    g.fillRect(dome.x - R, dome.y - R, R * 2, R * 2);
    g.restore();

    frontPetals.forEach(paintPetal);

    // halo so the flower reads as the lit subject
    g.save();
    g.globalCompositeOperation = "lighter";
    const hg = g.createRadialGradient(headX, headY, R * 0.5, headX, headY, R * 3.4);
    hg.addColorStop(0, `rgba(255,214,90,${0.16 + hover * 0.14})`);
    hg.addColorStop(1, "rgba(255,214,90,0)");
    g.fillStyle = hg;
    g.fillRect(headX - R * 4, headY - R * 4, R * 8, R * 8);
    g.restore();
  }
  const HINT_Y = 30; // scene px below the petals; raise to move the hint lower
  const hintText = options.hint === false ? null : (options.hint ?? "Click/Tap to Open Badge").toUpperCase();
  let hintSprite: HTMLCanvasElement | null = null;
  let hintSpriteKey = "";
  let hintClock = 0;
  let hintRect: { x: number; y: number; w: number; h: number } | null = null;

  function hintLines(): string[] {
    if (!hintText) return [];
    const v = viewMap();
    if (v.rw / v.sc >= lineW(hintText) * HQ + 16) return [hintText];
    let best = -1;
    for (let i = 0; i < hintText.length; i++) {
      if (hintText[i] === " " && (best < 0 || Math.abs(i - hintText.length / 2) < Math.abs(best - hintText.length / 2))) best = i;
    }
    return best < 0 ? [hintText] : [hintText.slice(0, best), hintText.slice(best + 1)];
  }

    function buildHint(lines: string[]): HTMLCanvasElement {
    const textW = Math.max(...lines.map(lineW));
    const w = textW + 8;
    const h = lines.length * 5 + (lines.length - 1) * 2 + 8;
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    const s = c.getContext("2d")!;

    // dark plate
    s.fillStyle = "rgba(8,10,16,0.8)";
    s.fillRect(1, 1, w - 2, h - 2);

    // yellow border (corners left out for a chamfered pixel look)
    s.fillStyle = rgba(PAL.pistil, 1, 0.9);
    s.fillRect(1, 0, w - 2, 1);
    s.fillRect(1, h - 1, w - 2, 1);
    s.fillRect(0, 1, 1, h - 2);
    s.fillRect(w - 1, 1, 1, h - 2);

    // yellow text
    s.fillStyle = rgba(PAL.pistil);
    lines.forEach((line, li) => {
      let x = Math.floor((w - lineW(line)) / 2);
      const y = 4 + li * 7;
      for (const ch of line) {
        const rows = glyphOf(ch);
        rows.forEach((row, gy) => {
          for (let gx = 0; gx < row.length; gx++) if (row[gx] === "#") s.fillRect(x + gx, y + gy, 1, 1);
        });
        x += rows[0].length + 1;
      }
    });

    if (HINT_PX === 1) return c;
    const out = document.createElement("canvas"); // upscale by whole canvas pixels so it stays crisp
    out.width = w * HINT_PX;
    out.height = h * HINT_PX;
    const o = out.getContext("2d")!;
    o.imageSmoothingEnabled = false;
    o.drawImage(c, 0, 0, out.width, out.height);
    return out;
  }

  function drawHint(time: number, e: number, dt: number): void {
    if (!hintText) return;
    hintClock += dt;
    const alpha = clamp((hintClock - 0.8) * 1.5, 0, 1) * clamp(1 - e * 5, 0, 1);
    if (alpha <= 0.01) {
      hintRect = null;
      return;
    }
    const lines = hintLines();
    const key = lines.join("|");
    if (!hintSprite || key !== hintSpriteKey) {
      hintSprite = buildHint(lines);
      hintSpriteKey = key;
    }
    const sp = hintSprite;
    const sw = sp.width / RES; // sprite size in scene px
    const sh = sp.height / RES;
    const baseY = snap(headBaseY + R * PETAL_REACH + HINT_Y);
    const bob = Math.round(Math.sin(time * 3.2) * 1.5 * motion) * HQ; // stepped, one pixel per step
    const left = snap(cx - sw / 2);
    const top = snap(baseY + 9 * HQ);
    const x = snap(cx);
    const tri = (tx: number, ty: number, color: string): void => {
      g.fillStyle = color;
      for (let i = 0; i < 4; i++) g.fillRect(snap(tx - i * HQ), snap(ty + i * HQ), (1 + i * 2) * HQ, HQ);
    };
    g.save();
    g.globalAlpha = alpha * (0.9 + 0.1 * hover);
    tri(x + HQ, baseY + bob + HQ, "rgba(0,0,0,0.5)");
    tri(x, baseY + bob, rgba(PAL.pistil, 1 + hover * 0.1));
    g.drawImage(sp, left, top, sw, sh);
    g.restore();
    hintRect = alpha > 0.3 ? { x: left, y: baseY - 2, w: sw, h: top + sh - (baseY - 2) } : null;
  }

  // ── frame ────────────────────────────────────────────────────────────────
  function frame(now: number): void {
    if (destroyed) return;
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    const time = now / 1000;

    hover += (hoverTarget - hover) * 0.12;

    // zoom progression
    if (zoomDir !== 0) {
      zoomRaw = clamp(zoomRaw + (zoomDir * dt * 1000) / zoomMs, 0, 1);
      const e = easeInOutCubic(zoomRaw);
      hooks.onZoomProgress?.(e); // [2] CONNECTION POINT
      if (zoomDir > 0 && zoomRaw >= 1) {
        zoomDir = 0;
        setState("zoomed");
        passportMount.style.pointerEvents = "auto";
        emit("sunflower:zoomed");
        hooks.onZoomComplete?.({ // [3] CONNECTION POINT
          mount: passportMount,
          flowerRect: flowerRect(),
          zoomOut,
        });
      } else if (zoomDir < 0 && zoomRaw <= 0) {
        zoomDir = 0;
        setState("idle");
        emit("sunflower:zoom-out-complete");
        hooks.onZoomOutComplete?.(); // [6]
      }
    }
    const cam = getCamera();
    const e = cam.e;

    g.setTransform(cam.zoom * RES, 0, 0, cam.zoom * RES, cam.tx * RES, cam.ty * RES);
    g.clearRect(-W, -H, W * 3, H * 3);

    drawSky(time);
    drawTreeline();
    drawGround();
    for (const f of field) drawFieldFlower(f, time);
    drawBeam(time);
    drawMainFlower(time);
    drawHint(time, e, dt);

    // screen-space focus vignette while zoomed
    g.setTransform(RES, 0, 0, RES, 0, 0);
    const vig = g.createRadialGradient(W / 2, H / 2, H * 0.25, W / 2, H / 2, H * 0.95);
    vig.addColorStop(0, "rgba(0,0,0,0)");
    vig.addColorStop(1, `rgba(0,0,0,${0.18 + e * 0.45})`);
    g.fillStyle = vig;
    g.fillRect(0, 0, W, H);

    if (!readyFired) {
      readyFired = true;
      hooks.onReady?.();
    }
    hooks.onFrame?.();
    raf = requestAnimationFrame(frame);
  }

  // ── interaction ──────────────────────────────────────────────────────────
  /** Maps client px <-> internal canvas px (handles object-fit: cover cropping). */
  function viewMap(): { sc: number; ox: number; oy: number; left: number; top: number; rw: number; rh: number } {
    const r = canvas.getBoundingClientRect();
    const sc = Math.max(r.width / W, r.height / H) || 1;
    return { sc, ox: (r.width - W * sc) / 2, oy: (r.height - H * sc) / 2, left: r.left, top: r.top, rw: r.width, rh: r.height };
  }
  function toWorld(ev: PointerEvent): Pt {
    const v = viewMap();
    return { x: (ev.clientX - v.left - v.ox) / v.sc, y: (ev.clientY - v.top - v.oy) / v.sc };
  }
  const isUi = (ev: Event): boolean =>
    pointerOnWindow && ev.target instanceof Element && ev.target.closest(UI_SELECTOR) !== null;
  const compactPointerLayout = (): boolean => window.innerWidth < 1024;
  const pointerInCompactHitArea = (ev: PointerEvent): boolean =>
    !compactPointerLayout() ||
    ev.clientY >= Math.max(window.innerHeight * 0.25, 96);
  const pointToSegmentDistance = (p: Pt, a: Pt, b: Pt): number => {
    const abX = b.x - a.x;
    const abY = b.y - a.y;
    const lengthSq = abX * abX + abY * abY;
    if (!lengthSq) return Math.hypot(p.x - a.x, p.y - a.y);
    const t = clamp(((p.x - a.x) * abX + (p.y - a.y) * abY) / lengthSq, 0, 1);
    return Math.hypot(p.x - (a.x + t * abX), p.y - (a.y + t * abY));
  };
  const nearFlower = (p: Pt, ev: PointerEvent): boolean => {
    if (!pointerInCompactHitArea(ev)) return false;
    if (hintRect && p.x >= hintRect.x && p.x <= hintRect.x + hintRect.w && p.y >= hintRect.y && p.y <= hintRect.y + hintRect.h) return true;
    if (!compactPointerLayout()) {
      return Math.hypot(p.x - headX, p.y - headY) <= R * clickRadius;
    }
    const compactRadius = R * 1.35;
    return (
      Math.hypot(p.x - headX, p.y - headY) <= compactRadius ||
      pointToSegmentDistance(p, { x: headX, y: headY }, { x: stemMidWorldX, y: stemMidWorldY }) <= compactRadius
    );
  };

  /** Camera: zooms until the center disc is `zoomDiscPx` wide and lands it on the anchor. */
  function getCamera(): { e: number; zoom: number; tx: number; ty: number } {
    const e = easeInOutCubic(zoomRaw);
    if (e === 0) return { e, zoom: 1, tx: 0, ty: 0 };
    const v = viewMap();
    const discPx = options.zoomDiscPx ? options.zoomDiscPx(v.rw, v.rh) : discFill * Math.min(v.rw, v.rh);
    const zFull = Math.max(1, discPx / (DISC_RADIUS * 2 * R * v.sc));
    const zoom = lerp(1, zFull, e);
    const a = options.zoomAnchor?.();
    const ax = a ? (a.x - v.left - v.ox) / v.sc : W / 2;
    const ay = a ? (a.y - v.top - v.oy) / v.sc : H / 2;
    const camX = lerp(cx, headX, e);
    const camY = lerp(H / 2, headY, e);
    return { e, zoom, tx: lerp(W / 2, ax, e) - camX * zoom, ty: lerp(H / 2, ay, e) - camY * zoom };
  }

  function flowerRect(): FlowerRect {
    const v = viewMap();
    const cam = getCamera();
    return {
      cx: v.ox + (cam.tx + headX * cam.zoom) * v.sc,
      cy: v.oy + (cam.ty + headY * cam.zoom) * v.sc,
      radius: R * PETAL_REACH * cam.zoom * v.sc,
      disc: R * DISC_RADIUS * cam.zoom * v.sc,
    };
  }

  function getFlowerClientCenter(): { x: number; y: number } {
    const v = viewMap();
    return {
      x: v.left + v.ox + headX * v.sc,
      y: v.top + v.oy + headY * v.sc,
    };
  }

  function getPistilClientCenter(): { x: number; y: number } {
    const v = viewMap();
    const cam = getCamera();
    return {
      x: v.left + v.ox + (cam.tx + pistilWorldX * cam.zoom) * v.sc,
      y: v.top + v.oy + (cam.ty + pistilWorldY * cam.zoom) * v.sc,
    };
  }

  function getPistilClientRadius(): number {
    const v = viewMap();
    const cam = getCamera();
    const centre = getPistilClientCenter();
    const edge = {
      x: v.left + v.ox + (cam.tx + (pistilWorldX + pistilDiscWorldR) * cam.zoom) * v.sc,
      y: v.top + v.oy + (cam.ty + pistilWorldY * cam.zoom) * v.sc,
    };
    return Math.hypot(edge.x - centre.x, edge.y - centre.y);
  }

  function centreFlower(): void {
    const { y } = getFlowerClientCenter();
    const delta = y - window.innerHeight / 2;
    if (Math.abs(delta) < 4) return;
    window.scrollBy({
      top: delta,
      behavior: reduceMotion ? "auto" : "smooth",
    });
  }

  function zoomIn(): void {
    if (!zoomEnabled || state !== "idle") return;
    setState("zooming-in");
    zoomDir = 1;
    emit("sunflower:zoom-start");
    hooks.onZoomStart?.(); // [1] CONNECTION POINT
  }

  function zoomOut(): void { // [5] CONNECTION POINT (call from the passport)
    if (state !== "zoomed" && state !== "zooming-in") return;
    setState("zooming-out");
    passportMount.style.pointerEvents = "none";
    zoomDir = -1;
    emit("sunflower:zoom-out-start");
    hooks.onZoomOutStart?.(); // [6]
  }

  const target: EventTarget = pointerOnWindow ? window : canvas;
  const leaveTarget: EventTarget = pointerOnWindow ? document.documentElement : canvas;
  const cursorEl: HTMLElement = pointerOnWindow ? document.documentElement : canvas;

  const onMove = (ev: PointerEvent): void => {
    const r = canvas.getBoundingClientRect();
    parX = clamp(((ev.clientX - r.left) / r.width) * 2 - 1, -1, 1);
    parY = clamp(((ev.clientY - r.top) / r.height) * 2 - 1, -1, 1);
    const near = zoomEnabled && state === "idle" && !isUi(ev) && nearFlower(toWorld(ev), ev);
    hoverTarget = near ? 1 : 0;
    cursorEl.style.cursor = near ? "pointer" : "";
  };
  const onLeave = (): void => { parX = 0; parY = 0; hoverTarget = 0; cursorEl.style.cursor = ""; };
  const onDown = (ev: PointerEvent): void => {
    if (zoomEnabled && state === "idle" && !isUi(ev) && nearFlower(toWorld(ev), ev)) {
      centreFlower();
      zoomIn();
    }
  };
  const onKey = (ev: KeyboardEvent): void => {
    if (!zoomEnabled) return;
    // Escape belongs to an open dialog (QR, missions, socials) first.
    if (ev.key === "Escape" && !document.querySelector("dialog[open]")) zoomOut();
    if (
      (ev.key === " " || ev.key === "Spacebar") &&
      state === "idle" &&
      !document.querySelector("dialog[open]") &&
      !isUi(ev) &&
      !(ev.target instanceof HTMLElement &&
        (ev.target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(ev.target.tagName)))
    ) {
      ev.preventDefault();
      centreFlower();
      zoomIn();
    }
  };

  target.addEventListener("pointermove", onMove as EventListener);
  leaveTarget.addEventListener("pointerleave", onLeave);
  target.addEventListener("pointerdown", onDown as EventListener);
  window.addEventListener("keydown", onKey);

  raf = requestAnimationFrame(frame);

  function setZoomEnabled(enabled: boolean): void {
    zoomEnabled = enabled;
    if (!enabled) {
      hoverTarget = 0;
      cursorEl.style.cursor = "";
      if (state === "zoomed" || state === "zooming-in") zoomOut();
    }
  }

  return {
    get state() { return state; },
    passportMount,
    getFlowerClientCenter,
    getPistilClientCenter,
    getPistilClientRadius,
    zoomIn,
    zoomOut,
    setZoomEnabled,
    destroy(): void {
      destroyed = true;
      cancelAnimationFrame(raf);
      target.removeEventListener("pointermove", onMove as EventListener);
      leaveTarget.removeEventListener("pointerleave", onLeave);
      target.removeEventListener("pointerdown", onDown as EventListener);
      window.removeEventListener("keydown", onKey);
      cursorEl.style.cursor = "";
      canvas.remove();
      passportMount.remove();
    },
  };
}