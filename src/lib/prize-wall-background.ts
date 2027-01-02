/**
 * shop-front-background.ts
 *
 * A prize-shop storefront drawn on a <canvas>: striped fabric awning, sign
 * board, a big glass window with lit shelves, and six tech prizes with
 * a bit of 3D depth (extruded bodies, rim lights, contact shadows).
 *
 *   The window is always a six-section display: 3 across x 2 down on
 *   landscape screens, 2 across x 3 down on tall / narrow ones. Each prize
 *   appears exactly once.
 *
 *   Prizes: Arduino kit, speaker, keyboard, gaming mouse (on a display
 *           stand), handheld console, robot kit.
 *
 * The shop is monochrome: everything is derived from ONE hue (default green).
 * Change `hue` for a different monochrome, or override individual colours via
 * `colors` - every colour control is documented on `ShopPalette` below.
 *
 * Motion is deliberately restrained: slow LED breathing, a barely-there
 * speaker pulse, a ~1px awning sway, an occasional robot blink.
 * The glass glare is painted once and never moves.
 *
 * Usage:
 *   import { PrizeWallBackground } from "./prize-wall-background";
 *   const bg = new PrizeWallBackground(document.body);
 *   // bg.pause(); bg.resume(); bg.destroy();
 *   // (ShopFrontBackground is exported as an alias of the same class.)
 */

/* -------------------------------------------------------------------------- */
/*                               COLOUR CONTROLS                              */
/* -------------------------------------------------------------------------- */

/**
 * Every colour the shop uses. Values are any CSS colour written as
 * `#rgb`, `#rrggbb`, `rgb()/rgba()` or `hsl()/hsla()`.
 * Lighter / darker shades (highlights, shadows, bevels) are derived from
 * these automatically, so you only ever set the base colour of each part.
 */
export interface ShopPalette {
  /** WALL - the face colour of the bricks in the border around the shop: the fascia above the awning, the pillars either side of the window and the wall under the window. Each brick varies slightly from this. */
  wall: string;
  /** WALL MORTAR - the mortar lines between the bricks. Also sets the colour of the readability veil (see `dim`): a light mortar gives a light veil, a dark one a dark veil. */
  wallMortar: string;
  /** SIGN BOARD - the dark plate behind the sign lettering (centre of the fascia). */
  signBoard: string;
  /** SIGN TEXT - the sign lettering, its glow, the board's trim line and the little bulbs around the board. */
  signText: string;
  /** AWNING STRIPE A - the light fabric stripes (every other stripe, on both the sloped top and the hanging valance). */
  awningStripeA: string;
  /** AWNING STRIPE B - the dark fabric stripes (the alternate stripes). */
  awningStripeB: string;
  /** AWNING TRIM - the metal rail where the slope meets the valance, plus the slanted side edges. */
  awningTrim: string;
  /** WINDOW FRAME - the outer window frame, the mullions (bars between panes) and the sill. */
  windowFrame: string;
  /** SHOP INTERIOR - the back wall, ceiling and side walls seen through the glass. Keep this the darkest colour. */
  interior: string;
  /** INTERIOR LIGHT - the light strips under each shelf, the wash they cast on the back wall and the pools of light on the shelves. */
  interiorLight: string;
  /** SHELVES - the shelf slabs the prizes sit on (top surface and front edge). */
  shelf: string;
  /** GLASS - the faint tint across the window and the colour of the static glare streaks. */
  glass: string;
  /** PRIZE BODY - main body of the prizes: speaker cabinet, console shell, circuit board, mouse shell. */
  productBody: string;
  /** PRIZE DARK - dark secondary parts: plinths, stands, key caps, cones, bezels, chips, cable. */
  productDark: string;
  /** PRIZE LIGHT - pale metal / plastic parts: USB port, pins, breadboard, robot shell, mouse stand plate, highlights. */
  productLight: string;
  /** PRIZE GLOW - everything that lights up: LEDs, key backlight, screen content, robot eyes, beacon, mouse underglow. */
  productGlow: string;
  /** PRICE TAG CARD - background of the little price cards on each shelf edge. */
  tagCard: string;
  /** PRICE TAG TEXT - the point cost and PTS label on the price cards. */
  tagText: string;
}

/** Builds a complete monochrome palette from a single hue (0-360). 150 = green. */
export function makeMonochromePalette(hue = 150): ShopPalette {
  const c = (s: number, l: number): string => `hsl(${hue}, ${s}%, ${l}%)`;
  return {
    wall: c(24, 72),
    wallMortar: c(18, 94),
    signBoard: c(22, 96),
    signText: c(62, 26),
    awningStripeA: c(25, 97),
    awningStripeB: c(46, 48),
    awningTrim: c(28, 84),
    windowFrame: c(20, 93),
    interior: c(34, 86),
    interiorLight: c(40, 99),
    shelf: c(22, 93),
    glass: c(40, 100),
    productBody: c(36, 50),
    productDark: c(34, 26),
    productLight: c(22, 93),
    productGlow: c(82, 42),
    tagCard: c(10, 100),
    tagText: c(45, 22),
  };
}

export interface ShopFrontOptions {
  /** Hue (0-360) the monochrome palette is generated from. Default 150 (green). */
  hue?: number;
  /** Override any individual colour (see ShopPalette for what each one controls). */
  colors?: Partial<ShopPalette>;
  /** Lettering on the sign board. Default "PRIZE SHOP". */
  signText?: string;
  /** Animation speed multiplier. Default 1. */
  speed?: number;
  /** 0..1 wash over the whole scene so UI on top stays readable. Light (tinted with the mortar colour) for light palettes, dark for dark ones. Default 0.1. */
  dim?: number;
  /** Seed for repeatable prize placement / brick texture. Default 5. */
  seed?: number;
  /** Point costs displayed on the six price tags. */
  prices?: number[];
  /** Render one still frame when the OS asks for reduced motion. Default true. */
  respectReducedMotion?: boolean;
  /** Pixels to nudge the storefront right of centre (the wall still fills the canvas). Default 0. */
  offsetX?: number | ((viewportWidth: number) => number);
}

/* -------------------------------------------------------------------------- */
/*                                   Helpers                                  */
/* -------------------------------------------------------------------------- */

type Ctx = CanvasRenderingContext2D;
type RGB = [number, number, number];
type V2 = [number, number];
type Stop = [number, string];
type Pal = Record<keyof ShopPalette, RGB>;

const TAU = Math.PI * 2;
const clamp = (v: number, a: number, b: number): number => Math.min(b, Math.max(a, v));
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
const fract = (x: number): number => x - Math.floor(x);
const tri = (x: number): number => Math.abs(2 * fract(x) - 1);
/** Smooth 0..1 sine wave; `hz` = cycles per second. */
const wave = (t: number, hz: number, phase = 0): number => 0.5 + 0.5 * Math.sin((t * hz + phase) * TAU);

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hslToRgb(h: number, s: number, l: number): RGB {
  const hh = ((h % 360) + 360) % 360;
  const ss = s / 100;
  const ll = l / 100;
  const k = (n: number): number => (n + hh / 30) % 12;
  const a = ss * Math.min(ll, 1 - ll);
  const f = (n: number): number => ll - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return [f(0) * 255, f(8) * 255, f(4) * 255];
}

function parseColor(input: string): RGB {
  const s = input.trim().toLowerCase();
  let m = /^#([0-9a-f]{3,8})$/.exec(s);
  if (m) {
    let h = m[1];
    if (h.length === 3 || h.length === 4) h = h.split("").map((ch) => ch + ch).join("");
    const n = parseInt(h.slice(0, 6), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  m = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)/.exec(s);
  if (m) return [Number(m[1]), Number(m[2]), Number(m[3])];
  m = /^hsla?\(\s*(-?[\d.]+)(?:deg)?[\s,]+([\d.]+)%[\s,]+([\d.]+)%/.exec(s);
  if (m) return hslToRgb(Number(m[1]), Number(m[2]), Number(m[3]));
  console.warn(`ShopFrontBackground: could not parse colour "${input}"`);
  return [255, 0, 255];
}

const mix = (a: RGB, b: RGB, t: number): RGB => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
/** k > 0 lightens toward white, k < 0 darkens toward black. */
const shade = (c: RGB, k: number): RGB => (k >= 0 ? mix(c, [255, 255, 255], k) : mix(c, [0, 0, 0], -k));
const css = (c: RGB, a = 1): string =>
  `rgba(${Math.round(c[0])},${Math.round(c[1])},${Math.round(c[2])},${Math.round(a * 1000) / 1000})`;
/** Shaded colour string: T(base, shade, alpha). */
const T = (c: RGB, k = 0, a = 1): string => css(shade(c, k), a);

function lin(ctx: Ctx, x0: number, y0: number, x1: number, y1: number, stops: Stop[]): CanvasGradient {
  const g = ctx.createLinearGradient(x0, y0, x1, y1);
  for (const [o, c] of stops) g.addColorStop(o, c);
  return g;
}
function rad(
  ctx: Ctx, x0: number, y0: number, r0: number, x1: number, y1: number, r1: number, stops: Stop[]
): CanvasGradient {
  const g = ctx.createRadialGradient(x0, y0, r0, x1, y1, r1);
  for (const [o, c] of stops) g.addColorStop(o, c);
  return g;
}

function rr(ctx: Ctx, x: number, y: number, w: number, h: number, r: number): void {
  const rad0 = Math.max(0, Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2));
  ctx.beginPath();
  ctx.moveTo(x + rad0, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad0);
  ctx.arcTo(x + w, y + h, x, y + h, rad0);
  ctx.arcTo(x, y + h, x, y, rad0);
  ctx.arcTo(x, y, x + w, y, rad0);
  ctx.closePath();
}

/** Soft glow (normal blending so it reads on light and dark backgrounds). */
function glow(ctx: Ctx, x: number, y: number, r: number, c: RGB, a: number): void {
  if (a <= 0.003) return;
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, css(c, a));
  g.addColorStop(1, css(c, 0));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fill();
}

function bez(p0: V2, p1: V2, p2: V2, p3: V2, u: number): V2 {
  const a = 1 - u;
  return [
    a * a * a * p0[0] + 3 * a * a * u * p1[0] + 3 * a * u * u * p2[0] + u * u * u * p3[0],
    a * a * a * p0[1] + 3 * a * a * u * p1[1] + 3 * a * u * u * p2[1] + u * u * u * p3[1],
  ];
}

/* -------------------------------------------------------------------------- */
/*                      3D toolkit (light comes from top-left)                */
/* -------------------------------------------------------------------------- */

interface Gfx {
  ctx: Ctx;
  p: Pal;
  /** Direction the back of an object recedes (screen units per unit of depth). */
  ex: number;
  ey: number;
}

/** Diagonal front-face gradient: lit top-left, shaded bottom-right. */
function face(ctx: Ctx, x: number, y: number, w: number, h: number, base: RGB, k = 0): CanvasGradient {
  return lin(ctx, x, y, x + w, y + h, [
    [0, T(base, k + 0.14)],
    [0.5, T(base, k)],
    [1, T(base, k - 0.2)],
  ]);
}

/** 1px bevel: light on top-left edges, dark on bottom-right. */
function rim(ctx: Ctx, x: number, y: number, w: number, h: number, r: number, a = 0.3): void {
  rr(ctx, x + 0.5, y + 0.5, Math.max(0, w - 1), Math.max(0, h - 1), r);
  ctx.strokeStyle = lin(ctx, x, y, x + w, y + h, [
    [0, `rgba(255,255,255,${a})`],
    [0.5, "rgba(255,255,255,0)"],
    [1, `rgba(0,0,0,${a})`],
  ]);
  ctx.lineWidth = 1;
  ctx.stroke();
}

/** Extruded rounded box: sides + lit top face, then the front face on top. */
function slab(
  g: Gfx, x: number, y: number, w: number, h: number, r: number, depth: number,
  base: RGB, k = 0, fill?: string | CanvasGradient
): void {
  const { ctx, ex, ey } = g;
  const n = Math.max(2, Math.ceil(depth / 1.6));
  const layers = (color: string): void => {
    ctx.fillStyle = color;
    for (let i = n; i >= 1; i--) {
      const o = (depth * i) / n;
      rr(ctx, x + ex * o, y + ey * o, w, h, r);
      ctx.fill();
    }
  };
  layers(T(base, k - 0.4));
  // the part of the extrusion above the front's top edge is the lit top face
  ctx.save();
  ctx.beginPath();
  ctx.rect(x - 600, y - 600, w + 1200, 600 + Math.min(r * 0.4, h * 0.2));
  ctx.clip();
  layers(T(base, k + 0.16));
  ctx.restore();
  rr(ctx, x, y, w, h, r);
  ctx.fillStyle = fill ?? face(ctx, x, y, w, h, base, k);
  ctx.fill();
  rim(ctx, x, y, w, h, r);
}

/** Round glossy bulb / LED. lvl 0..1 = how lit it is. */
function ledDome(g: Gfx, x: number, y: number, r: number, lvl: number): void {
  const { ctx, p } = g;
  ctx.fillStyle = T(p.productDark, -0.25);
  ctx.beginPath();
  ctx.arc(x, y, r * 1.28, 0, TAU);
  ctx.fill();
  const c = mix(shade(p.productGlow, -0.72), shade(p.productGlow, 0.12), lvl);
  ctx.fillStyle = rad(ctx, x - r * 0.35, y - r * 0.38, 0, x, y, r, [
    [0, css(shade(c, 0.55))],
    [0.55, css(c)],
    [1, css(shade(c, -0.4))],
  ]);
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fill();
  glow(ctx, x, y, r * 5, p.productGlow, 0.5 * lvl);
}

/** Glossy cable: shadow + body + highlight. */
function tube(g: Gfx, p0: V2, p1: V2, p2: V2, p3: V2, w: number, base: RGB, k: number): void {
  const { ctx } = g;
  const path = (): void => {
    ctx.beginPath();
    ctx.moveTo(p0[0], p0[1]);
    ctx.bezierCurveTo(p1[0], p1[1], p2[0], p2[1], p3[0], p3[1]);
  };
  ctx.lineCap = "round";
  ctx.save();
  ctx.translate(2.5, 3);
  path();
  ctx.strokeStyle = "rgba(0,0,0,0.3)";
  ctx.lineWidth = w;
  ctx.stroke();
  ctx.restore();
  path();
  ctx.strokeStyle = T(base, k - 0.25);
  ctx.lineWidth = w;
  ctx.stroke();
  ctx.save();
  ctx.translate(-w * 0.18, -w * 0.2);
  path();
  ctx.strokeStyle = T(base, k + 0.22);
  ctx.lineWidth = w * 0.4;
  ctx.stroke();
  ctx.restore();
}

/* -------------------------------------------------------------------------- */
/*                                    Prizes                                  */
/*  Unit space: origin = contact point on the shelf (bottom-centre),          */
/*  +y is down, prizes fit roughly x:[-100,100], y:[-155,0].                  */
/* -------------------------------------------------------------------------- */

type ItemFn = (g: Gfx, t: number) => void;

const drawArduino: ItemFn = (g, t) => {
  const { ctx, p } = g;

  slab(g, -98, -14, 196, 14, 3, 24, p.productDark, 0.05); // plinth

  // --- board ---
  slab(g, -90, -110, 118, 88, 5, 5, p.productBody, -0.1);
  slab(g, -100, -102, 30, 24, 2, 13, p.productLight, -0.1); // USB
  ctx.fillStyle = T(p.productDark, 0, 0.55);
  ctx.fillRect(-97, -99, 24, 3);
  slab(g, -98, -56, 24, 18, 2, 11, p.productDark, 0); // power jack
  slab(g, -30, -72, 46, 16, 1, 3.5, p.productDark, -0.2); // MCU
  ctx.fillStyle = T(p.productLight, -0.2);
  for (let i = 0; i < 10; i++) {
    ctx.fillRect(-28 + i * 4.4, -75, 2, 3);
    ctx.fillRect(-28 + i * 4.4, -56, 2, 3);
  }
  slab(g, -64, -106, 86, 8, 1, 6, p.productDark, -0.05); // headers
  slab(g, -64, -36, 86, 8, 1, 6, p.productDark, -0.05);
  ctx.fillStyle = T(p.productLight, 0.1);
  for (let i = 0; i < 15; i++) {
    ctx.fillRect(-62 + i * 5.6, -104, 2.2, 2.2);
    ctx.fillRect(-62 + i * 5.6, -34, 2.2, 2.2);
  }
  ctx.strokeStyle = T(p.productLight, 0.1, 0.7);
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(-44, -84, 5, 0, TAU);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(-34, -84, 5, 0, TAU);
  ctx.stroke();
  slab(g, -66, -64, 9, 9, 2, 3, p.productLight, -0.05); // reset
  ledDome(g, 19, -92, 2.4, 0.4 + 0.6 * wave(t, 0.3));
  ledDome(g, 19, -84, 2.4, 0.3);
  ledDome(g, 19, -76, 2.4, 0.3 + 0.2 * wave(t, 0.17, 0.4));

  // --- breadboard ---
  slab(g, 40, -102, 60, 80, 3, 6, p.productLight, 0.05);
  ctx.fillStyle = T(p.productDark, 0, 0.35);
  for (let r = 0; r < 14; r++) {
    if (r === 6 || r === 7) continue;
    for (let c = 0; c < 5; c++) ctx.fillRect(52 + c * 9, -98 + r * 5.4, 2, 2);
  }
  ctx.fillStyle = T(p.productDark, 0, 0.18);
  ctx.fillRect(44, -64, 52, 5);
  ctx.fillStyle = T(p.productDark, 0, 0.5);
  ctx.fillRect(44, -98, 1.4, 72);
  ctx.fillRect(95, -98, 1.4, 72);
  for (let i = 0; i < 4; i++) {
    const x = 50 + i * 13;
    slab(g, x - 5, -58, 10, 4, 1, 2, p.productBody, -0.25);
    ledDome(g, x, -80, 4.2, 0.45 + 0.55 * wave(t, 0.2, i * 0.22));
  }

  // --- jumper wires with a slow data pulse ---
  const wires: Array<[V2, V2, V2, V2]> = [
    [[-40, -108], [-40, -152], [52, -150], [53, -98]],
    [[6, -108], [6, -134], [88, -138], [88, -98]],
  ];
  wires.forEach((w, i) => {
    tube(g, w[0], w[1], w[2], w[3], 3.2, p.productBody, i === 0 ? 0.12 : -0.05);
    const pos = bez(w[0], w[1], w[2], w[3], fract(t * 0.07 + i * 0.5));
    glow(g.ctx, pos[0], pos[1], 8, p.productGlow, 0.5);
    ctx.fillStyle = T(p.productGlow, 0.4);
    ctx.beginPath();
    ctx.arc(pos[0], pos[1], 1.6, 0, TAU);
    ctx.fill();
  });
};

const drawSpeaker: ItemFn = (g, t) => {
  const { ctx, p } = g;
  const beat = wave(t, 0.7);
  const pump = beat * beat * beat;

  slab(g, -34, -8, 16, 8, 2, 10, p.productDark, -0.1); // feet
  slab(g, 18, -8, 16, 8, 2, 10, p.productDark, -0.1);
  slab(g, -45, -126, 90, 118, 14, 34, p.productBody, -0.08); // cabinet

  // baffle (recessed panel)
  rr(ctx, -39, -120, 78, 106, 10);
  ctx.fillStyle = lin(ctx, -39, -120, 39, -14, [[0, T(p.productDark, 0.06)], [1, T(p.productDark, -0.14)]]);
  ctx.fill();
  rr(ctx, -38, -119, 76, 104, 10);
  ctx.strokeStyle = lin(ctx, -39, -120, 39, -14, [[0, "rgba(0,0,0,0.55)"], [0.5, "rgba(0,0,0,0)"], [1, "rgba(255,255,255,0.12)"]]);
  ctx.lineWidth = 2;
  ctx.stroke();

  // tweeter
  ctx.fillStyle = lin(ctx, -13, -113, 13, -87, [[0, T(p.productDark, -0.35)], [1, T(p.productLight, -0.3)]]);
  ctx.beginPath();
  ctx.arc(0, -100, 13, 0, TAU);
  ctx.fill();
  ctx.fillStyle = rad(ctx, -3, -103, 0, 0, -100, 10.5, [
    [0, T(p.productBody, 0.32)],
    [0.5, T(p.productBody, -0.05)],
    [1, T(p.productDark, -0.1)],
  ]);
  ctx.beginPath();
  ctx.arc(0, -100, 9.5 * (1 + 0.01 * pump), 0, TAU);
  ctx.fill();

  // woofer
  glow(ctx, 0, -52, 58, p.productGlow, 0.07 + 0.08 * beat);
  ctx.fillStyle = lin(ctx, -32, -84, 32, -20, [[0, T(p.productDark, -0.4)], [1, T(p.productLight, -0.25)]]);
  ctx.beginPath();
  ctx.arc(0, -52, 33, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = css(p.productGlow, 0.3 + 0.25 * beat);
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.arc(0, -52, 34.5, 0, TAU);
  ctx.stroke();
  const rc = 26 * (1 + 0.012 * pump);
  ctx.fillStyle = rad(ctx, -7, -59, 2, 0, -52, rc, [
    [0, T(p.productBody, 0.24)],
    [0.55, T(p.productBody, -0.12)],
    [1, T(p.productDark, -0.15)],
  ]);
  ctx.beginPath();
  ctx.arc(0, -52, rc, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = "rgba(0,0,0,0.18)";
  ctx.lineWidth = 1;
  for (const f of [0.74, 0.5]) {
    ctx.beginPath();
    ctx.arc(0, -52, rc * f, 0, TAU);
    ctx.stroke();
  }
  ctx.fillStyle = rad(ctx, -3, -56, 0, 0, -52, 9.5 * (1 + 0.02 * pump), [
    [0, T(p.productLight, 0.2)],
    [1, T(p.productBody, -0.3)],
  ]);
  ctx.beginPath();
  ctx.arc(0, -52, 9.5 * (1 + 0.02 * pump), 0, TAU);
  ctx.fill();

  ctx.fillStyle = css(p.productGlow, 0.4 + 0.2 * beat);
  rr(ctx, -9, -19, 18, 2.5, 1.2);
  ctx.fill();

  // one faint, slow sound arc
  const q = fract(t * 0.2);
  ctx.strokeStyle = css(p.productGlow, (1 - q) * 0.12);
  ctx.lineWidth = 2;
  ctx.lineCap = "round";
  const ar = 62 + q * 36;
  ctx.beginPath();
  ctx.arc(0, -62, ar, -0.7, 0.7);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, -62, ar, Math.PI - 0.7, Math.PI + 0.7);
  ctx.stroke();
};

const drawKeyboard: ItemFn = (g, t) => {
  const { ctx, p } = g;

  slab(g, -86, -10, 172, 10, 3, 20, p.productDark, 0.04); // plinth
  slab(g, -72, -40, 8, 30, 2, 6, p.productDark, -0.05); // props
  slab(g, 64, -40, 8, 30, 2, 6, p.productDark, -0.05);
  slab(g, -88, -106, 176, 70, 8, 9, p.productBody, -0.32); // case
  glow(ctx, 0, -72, 95, p.productGlow, 0.05 + 0.03 * wave(t, 0.12));

  const key = (x: number, y: number, w: number, lvl: number): void => {
    rr(ctx, x - 1.6, y - 1.6, w + 3.2, 12.2, 3);
    ctx.fillStyle = css(p.productGlow, 0.22 * lvl);
    ctx.fill();
    slab(g, x, y, w, 9, 2, 2.6, p.productDark, 0.1);
    ctx.fillStyle = css(p.productGlow, 0.55 * lvl);
    ctx.fillRect(x + w / 2 - 1.6, y + 3.8, 3.2, 1.4);
  };
  const rows = [
    { n: 13, off: 0 },
    { n: 12, off: 4 },
    { n: 12, off: 7 },
    { n: 11, off: 11 },
  ];
  rows.forEach((row, r) => {
    for (let c = 0; c < row.n; c++) {
      const lvl = 0.5 + 0.35 * wave(t, 0.14, -(c * 0.06 + r * 0.03));
      key(-82 + row.off + c * 12.4, -100 + r * 11.2, 10.4, lvl);
    }
  });
  const sy = -100 + 4 * 11.2;
  const bottom: Array<[number, number]> = [[-62, 11], [-49, 11], [-36, 72], [40, 11], [53, 11]];
  bottom.forEach(([x, w], i) => key(x, sy, w, 0.5 + 0.3 * wave(t, 0.14, -(i * 0.1))));
};

/**
 * Gaming mouse on an angled display stand, seen head-on. The mouse lies back against
 * a slanted rest (nose up, buttons facing us), held by a small lip at the bottom and
 * a flat base underneath, like a vertical mouse dock.
 */
const drawMouse: ItemFn = (g, t) => {
  const { ctx, p } = g;
  const b = wave(t, 0.16);
  const cy = -77; // centre of the mouse
  const sc = 1.1; // mouse scale

  // --- base plate ---
  slab(g, -52, -10, 104, 10, 4, 22, p.productLight, -0.16);

  // --- slanted rest the mouse leans on (its top edge shows a thin lit face) ---
  slab(g, -46, -138, 92, 116, 9, 18, p.productLight, -0.1);
  ctx.fillStyle = lin(ctx, 0, -138, 0, -22, [[0, "rgba(255,255,255,0.28)"], [0.5, "rgba(255,255,255,0)"], [1, "rgba(0,0,0,0.2)"]]);
  rr(ctx, -46, -138, 92, 116, 9);
  ctx.fill();

  // cable: leaves the nose, loops over the top of the rest and down the right-hand side
  tube(g, [0, cy - 50], [0, -152], [58, -148], [62, -14], 3.4, p.productDark, 0.15);

  // soft shadow of the mouse on the rest, offset down-right
  const outline = (): void => {
    ctx.beginPath();
    ctx.moveTo(0, -46);
    ctx.bezierCurveTo(17, -46, 23, -28, 25, -6);
    ctx.bezierCurveTo(27, 16, 25, 35, 14, 43);
    ctx.bezierCurveTo(8, 47, -8, 47, -14, 43);
    ctx.bezierCurveTo(-25, 35, -27, 16, -25, -6);
    ctx.bezierCurveTo(-23, -28, -17, -46, 0, -46);
    ctx.closePath();
  };
  ctx.save();
  ctx.translate(7, cy + 6);
  ctx.scale(sc, sc);
  outline();
  ctx.fillStyle = "rgba(0,0,0,0.22)";
  ctx.fill();
  ctx.restore();

  // glow spilling out around the mouse
  glow(ctx, 0, cy + 6, 62, p.productGlow, 0.1 + 0.08 * b);

  // --- mouse (head-on, nose up) ---
  // thickness: a few dark copies stepped down-right
  ctx.fillStyle = T(p.productDark, -0.1);
  for (let d = 5; d >= 1; d--) {
    ctx.save();
    ctx.translate(d * 0.7, cy + d * 1.0);
    ctx.scale(sc, sc);
    outline();
    ctx.restore();
    ctx.fill();
  }
  // glowing rim along the lower edge
  ctx.save();
  ctx.beginPath();
  ctx.rect(-60, cy + 14, 120, 80);
  ctx.clip();
  ctx.translate(3.5, cy + 5);
  ctx.scale(sc, sc);
  outline();
  ctx.strokeStyle = css(p.productGlow, 0.6 + 0.3 * b);
  ctx.lineWidth = 1.8 / sc;
  ctx.stroke();
  ctx.restore();

  // shell
  ctx.save();
  ctx.translate(0, cy);
  ctx.scale(sc, sc);
  outline();
  ctx.fillStyle = rad(ctx, -9, -22, 2, 0, 0, 52, [
    [0, T(p.productBody, 0.34)],
    [0.5, T(p.productBody, 0.0)],
    [1, T(p.productBody, -0.4)],
  ]);
  ctx.fill();
  outline();
  ctx.strokeStyle = lin(ctx, -26, -46, 26, 46, [[0, T(p.productLight, 0.3, 0.55)], [1, "rgba(0,0,0,0.45)"]]);
  ctx.lineWidth = 1.2 / sc;
  ctx.stroke();

  // buttons, split line and scroll wheel
  ctx.strokeStyle = "rgba(0,0,0,0.5)";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(0, -45);
  ctx.lineTo(0, -10);
  ctx.moveTo(-23, -8);
  ctx.quadraticCurveTo(0, 0, 23, -8);
  ctx.stroke();
  ctx.strokeStyle = "rgba(255,255,255,0.12)";
  ctx.beginPath();
  ctx.moveTo(1.5, -44);
  ctx.lineTo(1.5, -11);
  ctx.stroke();
  rr(ctx, -4.5, -34, 9, 18, 4);
  ctx.fillStyle = T(p.productDark, -0.1);
  ctx.fill();
  rr(ctx, -1.8, -31, 3.6, 12, 1.8);
  ctx.fillStyle = css(p.productGlow, 0.7 + 0.2 * b);
  ctx.fill();
  // small glowing logo mark on the palm
  ctx.strokeStyle = css(p.productGlow, 0.55 + 0.3 * b);
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 22, 6, 0.5, TAU - 0.9);
  ctx.stroke();
  ctx.restore();
  glow(ctx, 0, cy - 24, 12, p.productGlow, 0.22 + 0.1 * b);

  // --- front lip that holds the mouse in place ---
  slab(g, -36, -27, 72, 8, 3, 8, p.productLight, -0.24);
  ctx.fillStyle = css(p.productGlow, 0.5 + 0.3 * b);
  rr(ctx, -30, -24.5, 60, 2.2, 1.1);
  ctx.fill();
};

const drawHandheld: ItemFn = (g, t) => {
  const { ctx, p } = g;

  slab(g, -42, -12, 84, 12, 3, 18, p.productDark, 0.04); // stand
  ctx.save();
  ctx.translate(0, 15); // rest the console on the stand
  slab(g, -78, -118, 156, 86, 18, 14, p.productBody, 0.02); // shell

  // screen bezel
  rr(ctx, -45, -108, 90, 66, 7);
  ctx.fillStyle = T(p.productDark, -0.1);
  ctx.fill();
  rr(ctx, -44.5, -107.5, 89, 65, 7);
  ctx.strokeStyle = lin(ctx, -45, -108, 45, -42, [[0, "rgba(0,0,0,0.6)"], [0.5, "rgba(0,0,0,0)"], [1, "rgba(255,255,255,0.14)"]]);
  ctx.lineWidth = 2;
  ctx.stroke();

  // screen: slow pong
  ctx.save();
  rr(ctx, -40, -103, 80, 56, 3);
  ctx.clip();
  const bg = shade(p.productGlow, -0.86);
  ctx.fillStyle = css(bg);
  ctx.fillRect(-40, -103, 80, 56);
  const bx = -33 + 66 * tri(t * 0.045);
  const by = -96 + 42 * tri(t * 0.07);
  const ly = -96 + 42 * tri((t - 0.9) * 0.07);
  ctx.fillStyle = css(p.productGlow, 0.3);
  for (let y = -103; y < -47; y += 6) ctx.fillRect(-0.6, y, 1.2, 3);
  ctx.fillStyle = css(shade(p.productGlow, -0.05));
  ctx.fillRect(-37, clamp(ly - 7, -101, -47 - 14), 3, 14);
  ctx.fillRect(34, clamp(by - 7 + Math.sin(t * 0.4) * 3, -101, -47 - 14), 3, 14);
  ctx.fillRect(bx - 2, by - 2, 4, 4);
  glow(ctx, bx, by, 11, p.productGlow, 0.45);
  ctx.fillStyle = "rgba(0,0,0,0.13)";
  for (let y = -103; y < -47; y += 3) ctx.fillRect(-40, y, 80, 1);
  ctx.fillStyle = lin(ctx, -40, -103, 10, -47, [[0, "rgba(255,255,255,0.1)"], [1, "rgba(255,255,255,0)"]]);
  ctx.fillRect(-40, -103, 80, 56);
  ctx.restore();

  // d-pad
  slab(g, -72, -78, 20, 7, 2, 3, p.productDark, 0.02);
  slab(g, -65.5, -84.5, 7, 20, 2, 3, p.productDark, 0.02);
  // buttons
  const btn = (x: number, y: number): void => {
    ctx.fillStyle = "rgba(0,0,0,0.35)";
    ctx.beginPath();
    ctx.arc(x + 1, y + 1.5, 5.4, 0, TAU);
    ctx.fill();
    ctx.fillStyle = rad(ctx, x - 1.8, y - 2, 0, x, y, 5.2, [[0, T(p.productBody, 0.38)], [1, T(p.productDark, 0)]]);
    ctx.beginPath();
    ctx.arc(x, y, 5, 0, TAU);
    ctx.fill();
  };
  btn(66, -72);
  btn(57, -81);
  btn(75, -81);
  btn(66, -90);
  ctx.fillStyle = T(p.productDark, 0, 0.8);
  rr(ctx, -16, -37, 12, 3, 1.5);
  ctx.fill();
  rr(ctx, 4, -37, 12, 3, 1.5);
  ctx.fill();
  ledDome(g, -70, -108, 1.8, 0.55 + 0.45 * wave(t, 0.25));
  ctx.restore();
};

const drawRobot: ItemFn = (g, t) => {
  const { ctx, p } = g;
  const breath = wave(t, 0.2);
  const bob = Math.sin(t * TAU * 0.12) * 0.8;

  slab(g, -34, -10, 24, 10, 4, 14, p.productDark, 0.05); // feet
  slab(g, 10, -10, 24, 10, 4, 14, p.productDark, 0.05);

  // arms (tiny sway)
  for (const s of [-1, 1]) {
    ctx.save();
    ctx.translate(34 * s, -66);
    ctx.rotate(Math.sin(t * TAU * 0.09 + (s > 0 ? 1 : 0)) * 0.025 * s);
    slab(g, -6, 0, 12, 38, 6, 10, p.productBody, 0.04);
    ctx.restore();
  }

  slab(g, -30, -72, 60, 62, 10, 26, p.productLight, -0.18); // body
  rr(ctx, -21, -62, 42, 28, 5);
  ctx.fillStyle = T(p.productDark, -0.05);
  ctx.fill();
  rr(ctx, -20.5, -61.5, 41, 27, 5);
  ctx.strokeStyle = lin(ctx, -21, -62, 21, -34, [[0, "rgba(0,0,0,0.6)"], [0.6, "rgba(0,0,0,0)"], [1, "rgba(255,255,255,0.15)"]]);
  ctx.lineWidth = 1.6;
  ctx.stroke();
  for (let i = 0; i < 3; i++) ledDome(g, -10 + i * 10, -48, 2.6, 0.4 + 0.6 * wave(t, 0.18, i * 0.3));
  ctx.fillStyle = T(p.productDark, 0.1, 0.6);
  for (let i = 0; i < 3; i++) ctx.fillRect(-12 + i * 9, -28, 6, 2);

  slab(g, -7, -82, 14, 12, 2, 8, p.productDark, 0);

  ctx.save();
  ctx.translate(0, bob);
  slab(g, -35, -134, 70, 56, 15, 30, p.productLight, -0.1); // head
  rr(ctx, -28, -127, 56, 42, 9);
  ctx.fillStyle = T(p.productDark, -0.15);
  ctx.fill();
  rr(ctx, -27.5, -126.5, 55, 41, 9);
  ctx.strokeStyle = lin(ctx, -28, -127, 28, -85, [[0, "rgba(0,0,0,0.65)"], [0.55, "rgba(0,0,0,0)"], [1, "rgba(255,255,255,0.16)"]]);
  ctx.lineWidth = 2;
  ctx.stroke();

  const blink = fract(t / 6) < 0.025;
  const open = blink ? 0.12 : 1;
  const look = Math.sin(t * TAU * 0.07) * 1.6;
  glow(ctx, look, -107, 38, p.productGlow, 0.12);
  for (const s of [-1, 1]) {
    const eh = 15 * open;
    rr(ctx, 12 * s + look - 5, -107 - eh / 2, 10, eh, 4);
    ctx.fillStyle = css(shade(p.productGlow, 0.05));
    ctx.fill();
  }
  ctx.strokeStyle = css(p.productGlow, 0.55 + 0.2 * breath);
  ctx.lineWidth = 2;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(-7, -93);
  ctx.quadraticCurveTo(0, -88.5, 7, -93);
  ctx.stroke();

  for (const s of [-1, 1]) ledDome(g, 40 * s, -106, 3, 0.15); // side bolts
  slab(g, -1.6, -148, 3.2, 14, 1, 3, p.productDark, 0.1);
  ledDome(g, 0, -151, 4, 0.45 + 0.55 * breath);
  ctx.restore();
};

// ---------------------------------------------------------------------------
// Replaces the previous sign. Paste this block into shop-front-background.ts,
// right after `drawRobot` and before `type ItemKind = ...`.
// (If you already pasted an earlier version, delete that `drawComingSoon`
//  block and use this one. The COMING_SOON flag and the drawFrame / paintTags
//  edits stay the same.)
// ---------------------------------------------------------------------------

/** Applies to slots with no entry. Set to false to show the six drawn prizes there. */
const COMING_SOON = true;

/**
 * A blank-style folded paper tent card (place-card) seen at a slight angle:
 * a wide front panel leaning back, with the dark side triangle of the fold
 * showing on the left, lettered "COMING SOON".
 */
function drawComingSoon(g: Gfx, H: number): void {
  const { ctx, p } = g;

  const W = 150; // front panel width
  const rise = 8; // how much higher the right end sits (perspective)
  const lean = 0.14; // top edge leans back (shifts left)
  const slope = rise / W;

  // face-local (0..W, 0..H) -> shelf space
  const TL: V2 = [-79, -H - 2];
  const map = (x: number, y: number): V2 => [TL[0] + x + lean * y, TL[1] - slope * x + y];
  const tl = map(0, 0);
  const bl = map(0, H);
  const br = map(W, H);
  const foot: V2 = [bl[0] - 16, bl[1] - 13]; // back foot of the fold, left side

  const paper = shade(p.productLight, 0.35);

  // soft shadow on the shelf
  ctx.beginPath();
  ctx.moveTo(foot[0] - 3, foot[1] + 2);
  ctx.lineTo(bl[0] - 2, bl[1] + 3);
  ctx.lineTo(br[0] + 6, br[1] + 4);
  ctx.lineTo(br[0] + 8, br[1] + 1);
  ctx.lineTo(bl[0] + 2, bl[1] - 1);
  ctx.closePath();
  ctx.fillStyle = "rgba(0,0,0,0.22)";
  ctx.fill();

  // side triangle of the fold (in shade)
  ctx.beginPath();
  ctx.moveTo(tl[0], tl[1]);
  ctx.lineTo(bl[0], bl[1]);
  ctx.lineTo(foot[0], foot[1]);
  ctx.closePath();
  ctx.fillStyle = lin(ctx, foot[0], foot[1], tl[0], tl[1], [
    [0, T(paper, -0.38)],
    [1, T(paper, -0.18)],
  ]);
  ctx.fill();

  // front panel + lettering, drawn in face-local coordinates
  ctx.save();
  ctx.transform(1, -slope, lean, 1, TL[0], TL[1]);

  ctx.fillStyle = lin(ctx, 0, 0, W, H, [
    [0, css(shade(paper, 0.1))],
    [0.6, css(paper)],
    [1, css(shade(paper, -0.1))],
  ]);
  ctx.fillRect(0, 0, W, H);

  // crisp top edge highlight and dark bottom edge, like the photo
  ctx.fillStyle = "rgba(255,255,255,0.7)";
  ctx.fillRect(0, 0, W, 1);
  ctx.fillStyle = "rgba(0,0,0,0.4)";
  ctx.fillRect(0, H - 1, W, 1);
  ctx.fillStyle = "rgba(0,0,0,0.08)";
  ctx.fillRect(W - 1, 0, 1, H);

  // lettering, auto-fitted to the panel
  const text = "COMING SOON";
  const target = W * 0.78;
  let fs = 13;
  ctx.font = `800 ${fs}px "Arial Black", "Trebuchet MS", system-ui, sans-serif`;
  const probe =
    Array.from(text).reduce((s, ch) => s + ctx.measureText(ch).width, 0) + fs * 0.2 * (text.length - 1);
  fs = Math.max(6, (fs * target) / probe);
  ctx.font = `800 ${fs}px "Arial Black", "Trebuchet MS", system-ui, sans-serif`;
  ctx.textBaseline = "middle";
  ctx.fillStyle = css(shade(p.productDark, -0.05));
  spacedText(ctx, text, W / 2, H / 2 + 1, fs * 0.2);
  ctx.restore();
}
/* -------------------------------------------------------------------------- */
/*                               Packaged entries                             */
/* -------------------------------------------------------------------------- */

/** A real shop entry: its point cost and (optionally) a picture of it. */
export interface ShopEntry {
  cost?: number;
  image?: string;
}

/** A rectangle as fractions (0..1) of the canvas, for HTML placed over it. */
export interface ShopBox {
  left: number;
  top: number;
  width: number;
  height: number;
}

/** The shop window, and the package area of each of the six shelves. */
export interface ShopGeometry {
  win: ShopBox;
  slots: ShopBox[];
}

/* The page and the background are mounted separately, so they talk through here. */
let currentShop: PrizeWallBackground | null = null;

function setCurrentShop(shop: PrizeWallBackground | null): void {
  currentShop = shop;
}
let shopEntries: ShopEntry[] = [];
let shopGeometry: ShopGeometry | null = null;
const shopWatchers = new Set<(geometry: ShopGeometry | null) => void>();

function publishGeometry(geometry: ShopGeometry | null): void {
  shopGeometry = geometry;
  shopWatchers.forEach((watch) => watch(geometry));
}
let shopPoints: number | null = null;

/** Show the player's balance under the bottom shelf (null hides it). */
export function showShopPoints(points: number | null): void {
  shopPoints = points;
  currentShop?.refresh();
}
/** Put entries on the shelves, whether or not the background exists yet. */
export function showShopEntries(entries: ShopEntry[]): void {
  shopEntries = entries;
  currentShop?.setEntries(entries);
}

/** Be told where the shelves are, now and after each resize. Returns an unsubscribe. */
export function watchShopGeometry(watch: (geometry: ShopGeometry | null) => void): () => void {
  shopWatchers.add(watch);
  watch(shopGeometry);
  return () => {
    shopWatchers.delete(watch);
  };
}

/**
 * An entry sealed in a plastic pouch. Same footprint and tilt as the COMING SOON
 * card. `img` is null when there is no usable picture, which shows a "?".
 */
function drawPackage(g: Gfx, img: HTMLImageElement | null, H: number): void {
  const { ctx, p } = g;

  const W = 150; // same size and placement as the COMING SOON card
  const slope = 8 / W;
  const lean = 0.14;
  const TL: V2 = [-79, -H - 2];
  const SEAL = 13; // width of the crimped strip at each end
  const teeth = Math.max(8, Math.round(H / 8));
  const bite = 2.4;

  // pouch outline with zig-zag (crimped) left and right ends
  const outline = (): void => {
    const step = H / teeth;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(W, 0);
    for (let i = 0; i < teeth; i++) {
      ctx.lineTo(W - bite, (i + 0.5) * step);
      ctx.lineTo(W, (i + 1) * step);
    }
    ctx.lineTo(0, H);
    for (let i = teeth - 1; i >= 0; i--) {
      ctx.lineTo(bite, (i + 0.5) * step);
      ctx.lineTo(0, i * step);
    }
    ctx.closePath();
  };

  ctx.save();
  ctx.transform(1, -slope, lean, 1, TL[0], TL[1]);

  // shadow, offset down-right
  ctx.save();
  ctx.translate(4, 3);
  outline();
  ctx.fillStyle = "rgba(0,0,0,0.2)";
  ctx.fill();
  ctx.restore();

  outline();
  ctx.save();
  ctx.clip();

  // plastic film
  ctx.fillStyle = lin(ctx, 0, 0, W, H, [
    [0, T(p.productLight, 0.55, 0.92)],
    [0.5, T(p.productLight, -0.02, 0.82)],
    [1, T(p.productLight, -0.18, 0.92)],
  ]);
  ctx.fillRect(0, 0, W, H);

  // contents: the picture (fitted, never stretched) or a "?"
  const bx = SEAL + 3;
  const by = 5;
  const bw = W - bx * 2;
  const bh = H - by * 2;
  if (img) {
    const iw = img.naturalWidth || bh;
    const ih = img.naturalHeight || bh;
    const k = Math.min(bw / iw, bh / ih);
    ctx.drawImage(img, bx + (bw - iw * k) / 2, by + (bh - ih * k) / 2, iw * k, ih * k);
  } else {
    ctx.font = `800 ${Math.round(Math.min(H * 0.65, 72))}px "Arial Black", "Trebuchet MS", system-ui, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = css(p.productDark);
    ctx.fillText("?", W / 2, H / 2 + 2);
  }

  // heat-sealed ends with fine ridges
  for (const x of [0, W - SEAL]) {
    ctx.fillStyle = T(p.productLight, -0.12, 0.75);
    ctx.fillRect(x, 0, SEAL, H);
    for (let i = 3; i < SEAL - 1; i += 3) {
      ctx.fillStyle = "rgba(0,0,0,0.14)";
      ctx.fillRect(x + i, 0, 1, H);
      ctx.fillStyle = "rgba(255,255,255,0.65)";
      ctx.fillRect(x + i + 1, 0, 1, H);
    }
  }

  // glossy streaks over the contents
  const streak = (x: number, w: number, a: number): void => {
    ctx.beginPath();
    ctx.moveTo(x + 24, 0);
    ctx.lineTo(x + 24 + w, 0);
    ctx.lineTo(x + w, H);
    ctx.lineTo(x, H);
    ctx.closePath();
    ctx.fillStyle = `rgba(255,255,255,${a})`;
    ctx.fill();
  };
  streak(22, 16, 0.22);
  streak(44, 4, 0.3);
  streak(104, 8, 0.16);
  ctx.fillStyle = "rgba(255,255,255,0.55)";
  ctx.fillRect(SEAL, 2, W - SEAL * 2, 1.4); // puffed top edge
  ctx.restore();

  outline();
  ctx.strokeStyle = T(p.productDark, 0.1, 0.55);
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.restore();
}

type ItemKind = "arduino" | "speaker" | "keyboard" | "mouse" | "handheld" | "robot";
const ITEMS: Record<ItemKind, ItemFn> = {
  arduino: drawArduino,
  speaker: drawSpeaker,
  keyboard: drawKeyboard,
  mouse: drawMouse,
  handheld: drawHandheld,
  robot: drawRobot,
};
const KINDS = Object.keys(ITEMS) as ItemKind[]; // exactly six: one per section

/* -------------------------------------------------------------------------- */
/*                                   Layout                                   */
/* -------------------------------------------------------------------------- */

interface Cell {
  x: number; y: number; u: number;
  /** Scale and height (in item units) of the package / card on this shelf. */
  pu: number; ph: number;
  kind: ItemKind;
  ex: number; ey: number;
  phase: number;
  tagX: number; tagY: number; tagW: number; tagH: number;
}

interface Layout {
  w: number; h: number; shift: number; shopW: number;
  signH: number; awnH: number; slopeH: number; valH: number;
  awnX: number; awnW: number; awnInset: number; stripes: number; scallop: number;
  winX: number; winY: number; winW: number; winH: number;
  f: number; m: number; cols: number; rows: number; paneW: number;
  innerX: number; innerY: number; innerW: number; innerH: number;
  spacing: number; shelfT: number; sd: number;
  sillH: number; riserTop: number;
  cells: Cell[];
}

/* -------------------------------------------------------------------------- */
/*                           Static painting (cached)                         */
/* -------------------------------------------------------------------------- */

function bevelBar(ctx: Ctx, x: number, y: number, w: number, h: number, base: RGB): void {
  ctx.fillStyle = lin(ctx, x, y, x + w, y + h, [[0, T(base, 0.14)], [1, T(base, -0.2)]]);
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = "rgba(255,255,255,0.14)";
  ctx.fillRect(x, y, w, 1);
  ctx.fillRect(x, y, 1, h);
  ctx.fillStyle = "rgba(0,0,0,0.4)";
  ctx.fillRect(x, y + h - 1, w, 1);
  ctx.fillRect(x + w - 1, y, 1, h);
}

function paintWall(ctx: Ctx, L: Layout, p: Pal, rand: () => number): void {
  const { w, h } = L;
  ctx.fillStyle = css(p.wallMortar);
  ctx.fillRect(0, 0, w, h);

  // running-bond bricks with a slight colour variation each
  const bw = clamp(w / 32, 34, 58);
  const rowH = Math.round(bw * 0.42);
  for (let r = 0; r * rowH < h + rowH; r++) {
    const y = r * rowH;
    const off = (r % 2) * (bw / 2);
    for (let x = -off; x < w; x += bw) {
      const bx = x + 1.5;
      const by = y + 1.5;
      const bwid = bw - 3;
      const bhei = rowH - 3;
      ctx.fillStyle = T(p.wall, (rand() - 0.5) * 0.16);
      ctx.fillRect(bx, by, bwid, bhei);
      ctx.fillStyle = "rgba(255,255,255,0.3)";
      ctx.fillRect(bx, by, bwid, 1.2);
      ctx.fillStyle = "rgba(0,0,0,0.14)";
      ctx.fillRect(bx, by + bhei - 1.5, bwid, 1.5);
    }
  }
  ctx.fillStyle = lin(ctx, 0, 0, 0, h, [[0, "rgba(255,255,255,0.08)"], [1, "rgba(0,0,0,0.12)"]]);
  ctx.fillRect(0, 0, w, h);

  // the window frame stands proud of the brick: soft shadow around it
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.45)";
  ctx.shadowBlur = 22;
  ctx.shadowOffsetY = 8;
  ctx.fillStyle = "#000";
  ctx.fillRect(L.winX, L.winY, L.winW, L.winH);
  ctx.restore();
}

function spacedText(ctx: Ctx, text: string, cx: number, cy: number, spacing: number): number {
  const chars = Array.from(text);
  const widths = chars.map((ch) => ctx.measureText(ch).width);
  const total = widths.reduce((a, b) => a + b, 0) + spacing * Math.max(0, chars.length - 1);
  let x = cx - total / 2;
  ctx.textAlign = "left";
  chars.forEach((ch, i) => {
    ctx.fillText(ch, x, cy);
    x += widths[i] + spacing;
  });
  return total;
}

function paintSign(ctx: Ctx, L: Layout, p: Pal, text: string): void {
  const { signH, shift } = L;
  const areaW = L.shopW;
  const bh = signH - 12;
  const bw = clamp(areaW * 0.5, 210, 540);
  const bx = shift + (areaW - bw) / 2;
  const by = 6;

  rr(ctx, bx + 2, by + 4, bw, bh, 6);
  ctx.fillStyle = "rgba(0,0,0,0.45)";
  ctx.fill();
  rr(ctx, bx, by, bw, bh, 6);
  ctx.fillStyle = lin(ctx, 0, by, 0, by + bh, [[0, T(p.signBoard, 0.1)], [1, T(p.signBoard, -0.2)]]);
  ctx.fill();
  rr(ctx, bx + 3, by + 3, bw - 6, bh - 6, 4);
  ctx.strokeStyle = T(p.signText, -0.2, 0.55);
  ctx.lineWidth = 1.2;
  ctx.stroke();
  rr(ctx, bx, by, bw, bh, 6);
  ctx.strokeStyle = T(p.windowFrame, 0.1);
  ctx.lineWidth = 2;
  ctx.stroke();

  // bulbs around the board
  const bulb = (x: number, y: number): void => {
    ctx.fillStyle = T(p.signText, 0.1, 0.9);
    ctx.beginPath();
    ctx.arc(x, y, 1.6, 0, TAU);
    ctx.fill();
  };
  for (let x = bx + 10; x < bx + bw - 6; x += 16) {
    bulb(x, by + 1.2);
    bulb(x, by + bh - 1.2);
  }

  // lettering
  let fs = Math.round(bh * 0.52);
  ctx.font = `800 ${fs}px "Arial Black", "Trebuchet MS", system-ui, sans-serif`;
  ctx.textBaseline = "middle";
  const probe = Array.from(text).reduce((s, ch) => s + ctx.measureText(ch).width, 0) + fs * 0.18 * Math.max(0, text.length - 1);
  if (probe > bw * 0.82) {
    fs = Math.max(8, Math.floor((fs * bw * 0.82) / probe));
    ctx.font = `800 ${fs}px "Arial Black", "Trebuchet MS", system-ui, sans-serif`;
  }
  ctx.shadowColor = css(p.signText, 0.35);
  ctx.shadowBlur = 5;
  ctx.fillStyle = css(p.signText);
  spacedText(ctx, text, shift + areaW / 2, by + bh / 2 + 1, fs * 0.18);
  ctx.shadowBlur = 0;
  ctx.shadowColor = "transparent";
}

function paintInterior(ctx: Ctx, L: Layout, p: Pal): void {
  const { innerX: x0, innerY: y0, innerW, innerH } = L;
  const x1 = x0 + innerW;
  const y1 = y0 + innerH;
  const ins = Math.min(innerW, innerH) * 0.07;
  const bx0 = x0 + ins;
  const bx1 = x1 - ins;
  const by0 = y0 + ins * 0.8;
  const by1 = y1 - ins * 0.4;

  ctx.save();
  ctx.beginPath();
  ctx.rect(x0, y0, innerW, innerH);
  ctx.clip();

  const poly = (pts: V2[], fill: string | CanvasGradient): void => {
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
  };
  // back wall
  ctx.fillStyle = lin(ctx, 0, by0, 0, by1, [[0, T(p.interior, 0.08)], [1, T(p.interior, -0.05)]]);
  ctx.fillRect(x0, y0, innerW, innerH);
  poly([[x0, y0], [x1, y0], [bx1, by0], [bx0, by0]], lin(ctx, 0, y0, 0, by0, [[0, T(p.interior, -0.25)], [1, T(p.interior, 0.02)]]));
  poly([[x0, y0], [bx0, by0], [bx0, by1], [x0, y1]], lin(ctx, x0, 0, bx0, 0, [[0, T(p.interior, -0.35)], [1, T(p.interior, -0.1)]]));
  poly([[x1, y0], [bx1, by0], [bx1, by1], [x1, y1]], lin(ctx, x1, 0, bx1, 0, [[0, T(p.interior, -0.38)], [1, T(p.interior, -0.12)]]));
  poly([[x0, y1], [x1, y1], [bx1, by1], [bx0, by1]], T(p.interior, -0.3));

  // faint wall panels
  ctx.fillStyle = T(p.interior, 0.2, 0.06);
  const pw = Math.max(26, innerW / 16);
  for (let x = bx0 + pw; x < bx1; x += pw) ctx.fillRect(x, by0, 1.2, by1 - by0);

  // light strips + wash from each compartment's ceiling
  for (let i = 0; i < L.rows; i++) {
    const cTop = y0 + i * L.spacing;
    ctx.fillStyle = lin(ctx, 0, cTop, 0, cTop + L.spacing * 0.9, [[0, css(p.interiorLight, 0.22)], [1, css(p.interiorLight, 0)]]);
    ctx.fillRect(x0, cTop, innerW, L.spacing * 0.9);
    ctx.fillStyle = lin(ctx, x0, 0, x1, 0, [
      [0, css(p.interiorLight, 0)],
      [0.15, css(shade(p.interiorLight, 0.2), 0.95)],
      [0.85, css(shade(p.interiorLight, 0.2), 0.95)],
      [1, css(p.interiorLight, 0)],
    ]);
    ctx.fillRect(x0 + innerW * 0.03, cTop, innerW * 0.94, 3);
  }
  ctx.restore();
}

function paintShelves(ctx: Ctx, L: Layout, p: Pal): void {
  const { innerX: x0, innerW, shelfT, sd } = L;
  const x1 = x0 + innerW;
  const cx = x0 + innerW / 2;
  ctx.save();
  ctx.beginPath();
  ctx.rect(x0, L.innerY, innerW, L.innerH);
  ctx.clip();
  for (let r = 0; r < L.rows; r++) {
    const sy = L.innerY + (r + 1) * L.spacing - shelfT;
    // shadow under the shelf
    ctx.fillStyle = lin(ctx, 0, sy + shelfT, 0, sy + shelfT + 22, [[0, "rgba(0,0,0,0.5)"], [1, "rgba(0,0,0,0)"]]);
    ctx.fillRect(x0, sy + shelfT, innerW, 22);
    // top surface (trapezoid receding to the centre)
    const k = 0.93;
    ctx.beginPath();
    ctx.moveTo(x0, sy);
    ctx.lineTo(x1, sy);
    ctx.lineTo(cx + (x1 - cx) * k, sy - sd);
    ctx.lineTo(cx + (x0 - cx) * k, sy - sd);
    ctx.closePath();
    ctx.fillStyle = lin(ctx, 0, sy - sd, 0, sy, [[0, T(p.shelf, -0.18)], [1, T(p.shelf, 0.2)]]);
    ctx.fill();
    // front edge
    ctx.fillStyle = lin(ctx, 0, sy, 0, sy + shelfT, [[0, T(p.shelf, 0.08)], [1, T(p.shelf, -0.3)]]);
    ctx.fillRect(x0, sy, innerW, shelfT);
    ctx.fillStyle = "rgba(255,255,255,0.28)";
    ctx.fillRect(x0, sy, innerW, 1);
    ctx.fillStyle = "rgba(0,0,0,0.4)";
    ctx.fillRect(x0, sy + shelfT - 1, innerW, 1);
  }
  ctx.restore();

  for (const c of L.cells) {
    // light pool on the shelf + faint spot cone
    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.scale(1, 0.3);
    glow(ctx, 0, 0, L.paneW * 0.42, p.interiorLight, 0.3);
    ctx.restore();
  }
}

function paintTags(ctx: Ctx, L: Layout, p: Pal, prices: number[]): void {
  L.cells.forEach((c, i) => {
    const { tagX: x, tagY: y, tagW: w, tagH: h } = c;
    rr(ctx, x - w / 2, y, w, h, 2);
    ctx.fillStyle = lin(ctx, 0, y, 0, y + h, [[0, T(p.tagCard, 0.1)], [1, T(p.tagCard, -0.15)]]);
    ctx.fill();
    ctx.strokeStyle = "rgba(0,0,0,0.45)";
    ctx.lineWidth = 1;
    ctx.stroke();

    const fs = Math.max(7, Math.round(h * 0.68));
    const price = prices[i];
    const label = price === undefined || !Number.isFinite(price) ? "PTS" : `${price} PTS`;
    ctx.font = `bold ${fs}px "Courier New", monospace`;
    ctx.textBaseline = "middle";
    ctx.textAlign = "center";
    ctx.fillStyle = css(p.tagText);
    ctx.fillText(label, x, y + h / 2 + 0.5);
  });
}

function paintPoints(ctx: Ctx, L: Layout, p: Pal, points: number): void {
  const text = `YOU HAVE ${points} PTS`;
  const bh = clamp(L.h - L.riserTop - 12, 22, 40);
  const y = L.riserTop + 6;
  const cx = L.winX + L.winW / 2;
  ctx.font = `bold ${Math.round(bh * 0.5)}px "Courier New", monospace`;
  const bw = ctx.measureText(text).width + bh;
  rr(ctx, cx - bw / 2, y, bw, bh, 6);
  ctx.fillStyle = css(p.tagCard);
  ctx.fill();
  ctx.strokeStyle = css(p.signText, 0.7);
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = css(p.tagText);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, cx, y + bh / 2 + 1);
}

/** One soft shadow in the shape of the awning, eased on every side. */
function paintAwningShadow(ctx: Ctx, L: Layout): void {
  const { awnX: x, awnW: w, signH, slopeH, awnH } = L;
  const rail = signH + slopeH;
  const bottom = signH + awnH;
  const dpr = ctx.getTransform().a; // shadow settings ignore the transform
  const far = L.w * 2; // draw the shape off-screen so only its shadow shows

  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.45)";
  ctx.shadowBlur = 40 * dpr; // higher = softer
  ctx.shadowOffsetX = far * dpr;
  ctx.shadowOffsetY = 20 * dpr; // how far the shadow drops
  const pull = 36; // keeps the blur from spilling past the sides
  ctx.beginPath();
  ctx.rect(x + pull - far, rail, w - pull * 2, bottom - rail);
  ctx.fillStyle = "#000";
  ctx.fill();
  ctx.restore();
}
function unwrapGoogleImgUrl(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.hostname.endsWith("google.com") && parsed.pathname === "/imgres") {
      return parsed.searchParams.get("imgurl") ?? rawUrl;
    }
  } catch {
    // Invalid URL; let Image() handle or reject it
  }
  return rawUrl;
}
function paintGlassAndFrame(ctx: Ctx, L: Layout, p: Pal): void {
  const { innerX: x0, innerY: y0, innerW, innerH, f, m, paneW, cols } = L;


  paintAwningShadow(ctx, L);

  // glass tint + recess shadow just inside the frame
  ctx.save();
  ctx.beginPath();
  ctx.rect(x0, y0, innerW, innerH);
  ctx.clip();
  ctx.fillStyle = lin(ctx, 0, y0, 0, y0 + innerH, [[0, css(p.glass, 0.07)], [1, css(p.glass, 0.02)]]);
  ctx.fillRect(x0, y0, innerW, innerH);
  ctx.fillStyle = lin(ctx, 0, y0, 0, y0 + 16, [[0, "rgba(0,0,0,0.5)"], [1, "rgba(0,0,0,0)"]]);
  ctx.fillRect(x0, y0, innerW, 16);
  ctx.fillStyle = lin(ctx, x0, 0, x0 + 14, 0, [[0, "rgba(0,0,0,0.4)"], [1, "rgba(0,0,0,0)"]]);
  ctx.fillRect(x0, y0, 14, innerH);
  ctx.fillStyle = lin(ctx, x0 + innerW, 0, x0 + innerW - 14, 0, [[0, "rgba(0,0,0,0.35)"], [1, "rgba(0,0,0,0)"]]);
  ctx.fillRect(x0 + innerW - 14, y0, 14, innerH);
  ctx.restore();

  // static glare, one set per pane
  for (let c = 0; c < cols; c++) {
    const px = x0 + c * (paneW + m);
    ctx.save();
    ctx.beginPath();
    ctx.rect(px, y0, paneW, innerH);
    ctx.clip();
    const slant = innerH * 0.6;
    const streak = (a: number, wd: number, alpha: number): void => {
      const sx = px + paneW * a;
      ctx.beginPath();
      ctx.moveTo(sx + slant, y0);
      ctx.lineTo(sx + slant + paneW * wd, y0);
      ctx.lineTo(sx + paneW * wd, y0 + innerH);
      ctx.lineTo(sx, y0 + innerH);
      ctx.closePath();
      ctx.fillStyle = lin(ctx, 0, y0, 0, y0 + innerH, [
        [0, css(shade(p.glass, 0.3), alpha)],
        [0.7, css(shade(p.glass, 0.3), alpha * 0.25)],
        [1, css(p.glass, 0)],
      ]);
      ctx.fill();
    };
    streak(0.12, 0.2, 0.15);
    streak(0.4, 0.06, 0.1);
    streak(-0.08, 0.05, 0.08);
    ctx.fillStyle = rad(ctx, px, y0, 0, px, y0, paneW * 0.55, [[0, css(p.glass, 0.12)], [1, css(p.glass, 0)]]);
    ctx.fillRect(px, y0, paneW, innerH);
    ctx.restore();
  }

  // frame + mullions
  const fr = p.windowFrame;
  bevelBar(ctx, L.winX, L.winY, L.winW, f, fr);
  bevelBar(ctx, L.winX, L.winY + L.winH - f, L.winW, f, fr);
  bevelBar(ctx, L.winX, L.winY, f, L.winH, fr);
  bevelBar(ctx, L.winX + L.winW - f, L.winY, f, L.winH, fr);
  for (let c = 1; c < cols; c++) bevelBar(ctx, x0 + c * paneW + (c - 1) * m, y0, m, innerH, fr);

  // sill
  const sy = L.winY + L.winH;
  const ex = 8;
  ctx.fillStyle = lin(ctx, 0, sy, 0, sy + 16, [[0, "rgba(0,0,0,0.55)"], [1, "rgba(0,0,0,0)"]]);
  ctx.fillRect(L.winX - ex, sy + L.sillH, L.winW + ex * 2, 16);
  ctx.fillStyle = lin(ctx, 0, sy, 0, sy + L.sillH, [[0, T(fr, 0.2)], [1, T(fr, -0.25)]]);
  ctx.fillRect(L.winX - ex, sy, L.winW + ex * 2, L.sillH);
  ctx.fillStyle = "rgba(255,255,255,0.3)";
  ctx.fillRect(L.winX - ex, sy, L.winW + ex * 2, 1.5);
  ctx.fillStyle = "rgba(0,0,0,0.4)";
  ctx.fillRect(L.winX - ex, sy + L.sillH - 1, L.winW + ex * 2, 1);
}

/* -------------------------------------------------------------------------- */
/*                                  Renderer                                  */
/* -------------------------------------------------------------------------- */

export class PrizeWallBackground {
  private readonly container: HTMLElement;
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly back: HTMLCanvasElement;
  private readonly front: HTMLCanvasElement;
  private readonly opts: Required<Omit<ShopFrontOptions, "colors" | "hue">>;
  private readonly pal: Pal;
  private readonly gfx: Gfx;

  private L!: Layout;
  private width = 0;
  private height = 0;
  private dpr = 1;
  private time = 0;
  private lastT = 0;
  private raf = 0;
  private running = false;
  private visible = false;
  private reduced = false;
  private resizeTimer = 0;
  private ro?: ResizeObserver;
  private prices: number[] = [];
  private entries: ShopEntry[] = [];
  /** One loader per picture URL; `ok` flips to true once it has loaded. */
  private readonly images = new Map<string, { img: HTMLImageElement; ok: boolean }>();

  constructor(container: HTMLElement = document.body, options: ShopFrontOptions = {}) {
    this.container = container;
    this.opts = {
      signText: options.signText ?? "PRIZE SHOP",
      speed: options.speed ?? 1,
      dim: clamp(options.dim ?? 0.1, 0, 1),
      seed: options.seed ?? 5,
      prices: options.prices ?? [],
      respectReducedMotion: options.respectReducedMotion ?? true,
      offsetX: options.offsetX ?? 0,
    };
    this.prices = options.prices ?? [];
    const merged: ShopPalette = { ...makeMonochromePalette(options.hue ?? 150), ...(options.colors ?? {}) };
    const pal = {} as Pal;
    (Object.keys(merged) as Array<keyof ShopPalette>).forEach((k) => {
      pal[k] = parseColor(merged[k]);
    });
    this.pal = pal;

    const isBody = container === document.body;
    this.canvas = document.createElement("canvas");
    this.canvas.setAttribute("aria-hidden", "true");
    this.canvas.setAttribute("data-dashboard-background", "prize");
    this.canvas.style.cssText = [
      `position:${isBody ? "fixed" : "absolute"}`,
      "inset:0",
      "width:100%",
      "height:100%",
      "pointer-events:none",
      "z-index:-1",
      "visibility:hidden",
    ].join(";");
    if (!isBody && getComputedStyle(container).position === "static") {
      container.style.position = "relative";
    }
    container.prepend(this.canvas);

    const ctx = this.canvas.getContext("2d");
    if (!ctx) throw new Error("ShopFrontBackground: 2D canvas not supported");
    this.ctx = ctx;
    this.back = document.createElement("canvas");
    this.front = document.createElement("canvas");
    this.gfx = { ctx, p: pal, ex: 0, ey: -0.5 };

    this.reduced =
      this.opts.respectReducedMotion && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    setCurrentShop(this);
    this.resize();
    this.setEntries(shopEntries);
    window.addEventListener("resize", this.onResize);
    document.addEventListener("visibilitychange", this.onVisibility);
    if (!isBody && typeof ResizeObserver !== "undefined") {
      this.ro = new ResizeObserver(this.onResize);
      this.ro.observe(container);
    }
    this.resume();
  }

  /** Start / continue the animation. */
  resume(): void {
    if (this.running || this.reduced || !this.visible) return;
    this.running = true;
    this.lastT = performance.now();
    this.raf = requestAnimationFrame(this.frame);
  }

  /** Show the prepared canvas and animate only while it is active. */
  setVisible(visible: boolean): void {
    this.visible = visible;
    this.canvas.style.visibility = visible ? "visible" : "hidden";
    if (visible) this.resume();
    else this.pause();
  }

  setPrices(prices: number[]): void {
    this.prices = prices.slice(0, this.L?.cells.length ?? 6);
    if (this.L) this.paintLayers(mulberry32(this.opts.seed));
    this.redrawStill();
  }

  private getGeometry(): ShopGeometry {
    const { w, h, cells, winX, winY, winW, winH } = this.L;
    return {
      win: { left: winX / w, top: winY / h, width: winW / w, height: winH / h },
      slots: cells.map((c) => ({
        left: (c.x - 82 * c.pu) / w,
        top: (c.y - (c.ph + 11) * c.pu) / h,
        width: (164 * c.pu) / w,
        height: ((c.ph + 12) * c.pu) / h,
      })),
    };
  }

  refresh(): void {
    if (!this.L) return;
    this.paintLayers(mulberry32(this.opts.seed));
    this.redrawStill();
  }

  /** Put entries on the shelves (first six). Each one is shown in a plastic package. */
  setEntries(entries: ShopEntry[]): void {
    const next = entries.slice(0, 6);
    if (JSON.stringify(next) === JSON.stringify(this.entries)) return;
    this.entries = next;
    for (const { image } of next) if (image) this.loadImage(image);
    this.setPrices(next.map((e) => e.cost ?? NaN));
  }

  private loadImage(rawUrl: string): void {
    const url = unwrapGoogleImgUrl(rawUrl);
    if (this.images.has(url)) return;

    const img = new Image();
    const record = { img, ok: false, failed: false };
    this.images.set(url, record);

    img.onload = () => {
      // 1x1 and 2x2 images are spacers, not real pictures
      const isSpacer = img.naturalWidth <= 2 && img.naturalHeight <= 2;
      record.ok = !isSpacer;
      record.failed = isSpacer;
      this.redrawStill();
    };

    img.onerror = () => {
      record.ok = false;
      record.failed = true;
      this.redrawStill();
    };

    img.src = url;
  }

  /** With reduced motion there is no animation loop, so repaint by hand. */
  private redrawStill(): void {
    if (this.reduced && this.L) this.drawFrame(2.4);
  }

  /** Pause the animation (the last frame stays visible). */
  pause(): void {
    this.running = false;
    cancelAnimationFrame(this.raf);
  }

  /** Remove the canvas and all listeners. */
  destroy(): void {
    this.pause();
    window.clearTimeout(this.resizeTimer);
    window.removeEventListener("resize", this.onResize);
    document.removeEventListener("visibilitychange", this.onVisibility);
    this.ro?.disconnect();
    this.canvas.remove();
    if (currentShop === this) {
      currentShop = null;
      publishGeometry(null);
    }
  }

  /* ------------------------------ lifecycle ------------------------------ */

  private onResize = (): void => {
    window.clearTimeout(this.resizeTimer);
    this.resizeTimer = window.setTimeout(() => this.resize(), 150);
  };

  private onVisibility = (): void => {
    if (document.hidden) this.pause();
    else this.resume();
  };

  private resize(): void {
    const isBody = this.container === document.body;
    const w = Math.max(1, isBody ? window.innerWidth : this.container.clientWidth);
    const h = Math.max(1, isBody ? window.innerHeight : this.container.clientHeight);
    this.width = w;
    this.height = h;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    for (const c of [this.canvas, this.back, this.front]) {
      c.width = Math.round(w * this.dpr);
      c.height = Math.round(h * this.dpr);
    }
    const rand = mulberry32(this.opts.seed);
    this.L = this.computeLayout(rand);
    this.paintLayers(rand);
    if (this.reduced) this.drawFrame(2.4);
    if (currentShop === this) publishGeometry(this.getGeometry());
  }

  private computeLayout(rand: () => number): Layout {
    const h = this.height;
    // storefront width: about 70% of a wide screen, the full width of a phone
    const w = Math.min(this.width, Math.max(420, Math.min(this.width * 0.7, h * 1.3)));
    const spare = this.width - w;
    const offsetX = typeof this.opts.offsetX === "function" ? this.opts.offsetX(this.width) : this.opts.offsetX;
    const shift = clamp(spare / 2 + offsetX, 0, spare); // left edge of the storefront
    const signH = clamp(h * 0.085, 44, 80);
    let awnH = clamp(h * 0.2, 90, 180);
    let riserH = clamp(h * 0.11, 48, 100);
    const sillH = clamp(h * 0.02, 10, 18);
    const gap = 6;
    let winH = h - signH - awnH - gap - riserH - sillH;
    const minWin = 170;
    if (winH < minWin) {
      const deficit = minWin - winH;
      const takeAwn = Math.min(deficit * 0.5, awnH - 64);
      awnH -= takeAwn;
      const takeRiser = Math.min(deficit - takeAwn, riserH - 28);
      riserH -= takeRiser;
      winH = Math.max(80, h - signH - awnH - gap - riserH - sillH);
    }
    const margin = clamp(w * 0.06, 20, 120);
    const f = clamp(w * 0.01, 7, 14);
    const m = f * 0.8;
    const winInset = margin + w * 0.01; // bigger number = narrower window
    const winX = shift + winInset;
    const winW = w - winInset * 2;
    const winY = signH + awnH + gap;
    const innerX = winX + f;
    const innerY = winY + f;
    const innerW = winW - 2 * f;
    const innerH = winH - 2 * f;

    // Always six sections: 3 across x 2 down, or 2 across x 3 down when the window
    // is taller than it is wide (phones, portrait windows).
    const tall = innerW < innerH;
    const cols = tall ? 2 : 3;
    const rows = tall ? 3 : 2;
    const paneW = (innerW - (cols - 1) * m) / cols;
    const spacing = innerH / rows;
    const shelfT = clamp(spacing * 0.085, 10, 20);
    const sd = clamp(spacing * 0.13, 18, 36);

    const awnPad = margin * 0.3;
    const awnX = shift + awnPad;
    const awnW = w - awnPad * 2;
    const stripeTarget = clamp(awnW / 18, 34, 62);
    const stripes = Math.max(6, 2 * Math.round(awnW / (2 * stripeTarget)));
    const awnInset = clamp(awnW * 0.035, 12, 46);
    const scallop = Math.min((awnW / stripes) * 0.4, 18);

    // seeded shuffle so the prizes land in a different order per seed
    const order = KINDS.slice();
    for (let i = order.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [order[i], order[j]] = [order[j], order[i]];
    }

    const cells: Cell[] = [];
    const cxWin = innerX + innerW / 2;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const cx = innerX + c * (paneW + m) + paneW / 2;
        const shelfFront = innerY + (r + 1) * spacing - shelfT;
        const contactY = shelfFront - sd * 0.45;
        const usable = spacing - shelfT - sd * 0.45 - 12;
        const u = Math.max(0.2, Math.min((paneW * 0.8) / 205, usable / 168));
        // packages and cards fill 80% of the pane, leaving room above for the name
        const room = contactY - (innerY + r * spacing);
        const pu = (paneW * 0.7) / 159; // 150 wide plus the lean
        const tall80 = Math.max(24, Math.min(room * 0.7, room - 38));
        const ph = Math.max(40, tall80 / pu - 10);
        const tagH = clamp(shelfT * 0.82, 8, 15);
        cells.push({
          x: cx, y: contactY, u, pu, ph,
          kind: order[r * cols + c], // 6 cells, 6 prizes: each shown once
          ex: clamp((cxWin - cx) / (innerW * 0.5), -1, 1) * 0.55,
          ey: -0.5,
          phase: rand() * 30,
          tagX: cx,
          tagY: shelfFront + (shelfT - tagH) / 2,
          tagW: clamp(paneW * 0.36, 58, 100),
          tagH,
        });
      }
    }

    return {
      w: this.width, h, shift, shopW: w, signH, awnH, slopeH: awnH * 0.6, valH: awnH * 0.4,
      awnX, awnW, awnInset, stripes, scallop,
      winX, winY, winW, winH, f, m, cols, rows, paneW,
      innerX, innerY, innerW, innerH, spacing, shelfT, sd,
      sillH, riserTop: winY + winH + sillH,
      cells,
    };
  }

  private paintLayers(rand: () => number): void {
    const dpr = this.dpr;
    const L = this.L;
    const p = this.pal;

    const b = this.back.getContext("2d");
    if (b) {
      b.setTransform(dpr, 0, 0, dpr, 0, 0);
      b.clearRect(0, 0, L.w, L.h);
      paintWall(b, L, p, rand);
      paintSign(b, L, p, this.opts.signText);
      paintInterior(b, L, p);
      paintShelves(b, L, p);
      paintTags(b, L, p, this.prices);
    }
    const f = this.front.getContext("2d");
    if (f) {
      f.setTransform(dpr, 0, 0, dpr, 0, 0);
      f.clearRect(0, 0, L.w, L.h);
      paintGlassAndFrame(f, L, p);
      if (shopPoints !== null) paintPoints(f, L, p, shopPoints);
    }
  }

  /* ------------------------------- animation ------------------------------ */

  private frame = (now: number): void => {
    if (!this.running) return;
    const dt = Math.min(0.05, (now - this.lastT) / 1000) * this.opts.speed;
    this.lastT = now;
    this.time += dt;
    this.drawFrame(this.time);
    this.raf = requestAnimationFrame(this.frame);
  };

  private drawFrame(t: number): void {
    const { ctx, dpr, width: w, height: h, L, pal: p } = this;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.globalCompositeOperation = "source-over";
    ctx.drawImage(this.back, 0, 0, w, h);

    // prizes
    const g = this.gfx;
    for (const [i, c] of L.cells.entries()) {
      ctx.save();
      ctx.translate(c.x, c.y);
      const entry = this.entries[i];
      const packaged = Boolean(entry) || COMING_SOON;
      const u = packaged ? c.pu : c.u;
      ctx.scale(u, u);
      // contact shadow
      ctx.fillStyle = "rgba(0,0,0,0.38)";
      ctx.beginPath();
      ctx.ellipse(7, 1, 80, 8, 0, 0, TAU);
      ctx.fill();
      ctx.fillStyle = "rgba(0,0,0,0.3)";
      ctx.beginPath();
      ctx.ellipse(3, 0, 58, 4.5, 0, 0, TAU);
      ctx.fill();
      g.ex = c.ex;
      g.ey = c.ey;
      if (entry) {
        const record = entry.image ? this.images.get(entry.image) : undefined;
        drawPackage(g, record?.ok ? record.img : null, c.ph);
      } else {
        if (COMING_SOON) drawComingSoon(g, c.ph);
        else ITEMS[c.kind](g, t + c.phase);
      }
      ctx.restore();
    }

    ctx.drawImage(this.front, 0, 0, w, h);
    this.drawAwning(ctx, t);

    // very slow sign glow
    ctx.save();
    ctx.translate(L.shift + L.shopW / 2, L.signH / 2);
    ctx.scale(Math.min(L.shopW * 0.3, 280) / (L.signH * 0.5), 1);
    glow(ctx, 0, 0, L.signH * 0.5, p.signText, 0.05 + 0.04 * wave(t, 0.1));
    ctx.restore();

    if (this.opts.dim > 0) {
      const m = p.wallMortar;
      const light = (0.299 * m[0] + 0.587 * m[1] + 0.114 * m[2]) / 255 > 0.5;
      ctx.fillStyle = light ? css(shade(m, 0.6), this.opts.dim) : css(shade(p.wall, -0.85), this.opts.dim);
      ctx.fillRect(0, 0, w, h);
    }
  }

  private drawAwning(ctx: Ctx, t: number): void {
    const { L, pal: p } = this;
    const { awnX, awnW, signH, slopeH, stripes: n, awnInset, scallop } = L;
    const rail = signH + slopeH;
    const sw = awnW / n;
    const topSpan = (awnW - 2 * awnInset) / n;
    const right = awnX + awnW;

    const fold = (x0: number, x1: number, y0: number, y1: number): void => {
      ctx.fillStyle = lin(ctx, x0, 0, x1, 0, [
        [0, "rgba(0,0,0,0.2)"],
        [0.2, "rgba(0,0,0,0)"],
        [0.7, "rgba(255,255,255,0.03)"],
        [1, "rgba(0,0,0,0.17)"],
      ]);
      ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
    };


    // sloped top
    for (let i = 0; i < n; i++) {
      const base = i % 2 === 0 ? p.awningStripeA : p.awningStripeB;
      const xt0 = awnX + awnInset + i * topSpan;
      const xt1 = xt0 + topSpan;
      const xb0 = awnX + i * sw;
      const xb1 = xb0 + sw;
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(xt0, signH);
      ctx.lineTo(xt1, signH);
      ctx.lineTo(xb1, rail);
      ctx.lineTo(xb0, rail);
      ctx.closePath();
      ctx.clip();
      ctx.fillStyle = lin(ctx, 0, signH, 0, rail, [[0, T(base, -0.3)], [0.6, T(base, -0.06)], [1, T(base, 0.04)]]);
      const minX = Math.min(xt0, xb0) - 1;
      const maxX = Math.max(xt1, xb1) + 1;
      ctx.fillRect(minX, signH, maxX - minX, slopeH);
      fold(minX, maxX, signH, rail);
      ctx.restore();
    }
    // slanted side edges
    ctx.strokeStyle = T(p.awningTrim, -0.2);
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(awnX + awnInset, signH);
    ctx.lineTo(awnX, rail);
    ctx.moveTo(right - awnInset, signH);
    ctx.lineTo(right, rail);
    ctx.stroke();

    // rail
    ctx.fillStyle = lin(ctx, 0, rail, 0, rail + 7, [[0, T(p.awningTrim, 0.25)], [1, T(p.awningTrim, -0.3)]]);
    ctx.fillRect(awnX, rail, awnW, 7);
    ctx.fillStyle = "rgba(255,255,255,0.35)";
    ctx.fillRect(awnX, rail, awnW, 1);

    // valance with scalloped hem (gentle sway)
    const vt = rail + 7;
    const vb = signH + L.awnH;
    const sway = (k: number): number => Math.sin(t * 0.5 + k * 0.5) * 0.9;
    for (let i = 0; i < n; i++) {
      const base = i % 2 === 0 ? p.awningStripeA : p.awningStripeB;
      const x0 = awnX + i * sw;
      const x1 = x0 + sw;
      const s0 = sway(i);
      const s1 = sway(i + 1);
      const sm = (s0 + s1) / 2 + Math.sin(t * 0.7 + i) * 0.4;
      const path = (): void => {
        ctx.beginPath();
        ctx.moveTo(x0, vt);
        ctx.lineTo(x1, vt);
        ctx.lineTo(x1, vb + s1);
        ctx.bezierCurveTo(x1, vb + scallop * 1.35 + sm, x0, vb + scallop * 1.35 + sm, x0, vb + s0);
        ctx.closePath();
      };
      ctx.save();
      path();
      ctx.clip();
      ctx.fillStyle = lin(ctx, 0, vt, 0, vb + scallop, [[0, T(base, -0.22)], [0.3, T(base, 0.0)], [1, T(base, 0.04)]]);
      ctx.fillRect(x0 - 1, vt, sw + 2, vb - vt + scallop * 2 + 4);
      fold(x0, x1, vt, vb + scallop * 2 + 4);
      ctx.restore();
      path();
      ctx.strokeStyle = T(base, -0.45, 0.5);
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }
    ctx.fillStyle = lin(ctx, 0, vt, 0, vt + 10, [[0, "rgba(0,0,0,0.3)"], [1, "rgba(0,0,0,0)"]]);
    ctx.fillRect(awnX, vt, awnW, 10);
  }
}

