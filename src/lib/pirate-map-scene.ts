/**
 * pirate-map-scene.ts
 * ---------------------------------------------------------------------------
 * A lightly animated, slightly realistic pirate map on an old wooden table
 * drawn on a <canvas>, inspired by `waterfall-scene.ts`:
 *   - Centered on the X axis and subtly shifted/tilted on the Y axis so rolled
 *     ring ends show depth without X drift, extending near the edges.
 *   - Winding left-to-right broken red dashed line with uneven dash lengths,
 *     irregular gaps, and hand-drawn wobble leading to a large messy "X".
 *   - Bird's-eye Polonsky Commons field on the map with head-on treasure-map
 *     trees throughout the field and 6 natural empty patches blended in.
 *   - Up to 10 bigger, detailed hunt Easter eggs placed anywhere except
 *     within 125px of the red markings.
 *
 * Quick start:
 *   import { mountPirateMapBackground } from "./pirate-map-scene";
 *   const bg = mountPirateMapBackground({ seed: 42, easterEggs: 10 });
 *   // bg.destroy();
 * ---------------------------------------------------------------------------
 */
export const HUNT_OPENS_AT = new Date(process.env.HUNT_OPENS_AT ?? "2027-01-29T00:00:00-05:00");
export const isHuntOpen = (now: Date = new Date()): boolean => now >= HUNT_OPENS_AT;
export type EasterEggKind =
    | "compass"
    | "coin"
    | "feather"
    | "acorn"
    | "lantern"
    | "bottle"
    | "key"
    | "shell"
    | "star"
    | "clover";

export interface EasterEgg {
    id: number;
    kind: EasterEggKind;
    x: number;
    y: number;
    r: number;
    rot: number;
    phase: number;
    onMap: boolean;
}

export interface EmptyPatch {
    id: number;
    x: number;
    y: number;
    rx: number;
    ry: number;
}
export interface HuntRect { x: number; y: number; w: number; h: number }
export interface HuntTargets {
    lavender: HuntRect;
    relics: { id: number; kind: EasterEggKind; x: number; y: number; r: number }[];
    compass: { letter: "N" | "E" | "S" | "W"; order: number; x: number; y: number; r: number }[];
}
interface Relic { id: number; kind: EasterEggKind; x: number; y: number; r: number; size: number; phase: number }
type RGB = [number, number, number];
type RNG = () => number;

const TAU = Math.PI * 2;
const MAX_EASTER_EGGS = 25;
const EMPTY_PATCH_COUNT = 0;
const RED_MARKING_CLEARANCE_PX = 15;
/** Loop width as a fraction of loop height. Smaller = skinnier, more elongated (0.25 very tall, 0.6 nearly round). */
const LOOP_WIDTH_RATIO = 0.55;
/** 0..1: how far the line travels forward while it loops. Higher = looser, more spread-out loop. */
const LOOP_ADVANCE = 0.11;
/** At or below this width (and in portrait) the map is laid on its side. 768 = Tailwind's "md". */
const MEDIUM_BREAKPOINT = 768;
const RELIC_REF_W = 1919;
const RELIC_REF_H = 846;
const RELIC_SPOTS: { kind: EasterEggKind; x: number; y: number }[] = [
    { kind: "feather", x: 134, y: 326 },
    { kind: "coin", x: 454, y: 554 },
    { kind: "star", x: 1002, y: 360 },
    { kind: "bottle", x: 1717, y: 208 },
    { kind: "compass", x: 1444, y: 641 },
    { kind: "lantern", x: 1020, y: 748 },
];
const RELIC_TINT = "rgba(70, 176, 96, 0.55)";
// ===========================================================================
// Helpers
// ===========================================================================
const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
const shade = (c: RGB, k: number): RGB => [
    clamp(c[0] * k, 0, 255),
    clamp(c[1] * k, 0, 255),
    clamp(c[2] * k, 0, 255),
];
const mix = (a: RGB, b: RGB, t: number): RGB => [
    lerp(a[0], b[0], t),
    lerp(a[1], b[1], t),
    lerp(a[2], b[2], t),
];
const css = (c: RGB, a = 1): string =>
    `rgba(${Math.round(c[0])},${Math.round(c[1])},${Math.round(c[2])},${a})`;

function mulberry32(seed: number): RNG {
    let a = seed >>> 0;
    return () => {
        a = (a + 0x6d2b79f5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

const between = (rng: RNG, lo: number, hi: number): number => lo + (hi - lo) * rng();
const hash = (n: number): number => {
    const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
    return s - Math.floor(s);
};

function makeNoise2D(rng: RNG): (x: number, y: number) => number {
    const a = 2.8 + rng() * 2.2;
    const b = 3.5 + rng() * 2.2;
    const c = 4.9 + rng() * 2.4;
    const d = 4.1 + rng() * 2.2;
    const p = rng() * TAU;
    const q = rng() * TAU;
    const r = rng() * TAU;
    return (x, y) =>
        (Math.sin(x * a + p) * Math.sin(y * b + q) + Math.sin(x * c + y * d + r)) * 0.5;
}

// ===========================================================================
// Naturalistic palettes
// ===========================================================================
const WOOD = {
    dark: [56, 35, 20] as RGB,
    mid: [92, 58, 34] as RGB,
    light: [128, 84, 49] as RGB,
    grain: [40, 23, 12] as RGB,
};

const PARCHMENT = {
    base: [247, 234, 200] as RGB,
    warm: [238, 216, 172] as RGB,
    edge: [212, 182, 128] as RGB,
    shadow: [136, 100, 58] as RGB,
    ink: [82, 46, 20] as RGB,
    crimson: [172, 30, 24] as RGB,
};

const COMMONS_GRASS = {
    sunlit: [118, 184, 76] as RGB,
    mid: [84, 152, 64] as RGB,
    shaded: [58, 118, 52] as RGB,
    path: [198, 178, 130] as RGB,
};

const TREE_SHADE = {
    trunkDark: [74, 46, 28] as RGB,
    trunkLight: [112, 72, 44] as RGB,
    deep: [34, 92, 46] as RGB,
    mid: [72, 142, 56] as RGB,
    sunlit: [148, 198, 84] as RGB,
};

// ===========================================================================
// Scene data shapes
// ===========================================================================
interface Tree {
    x: number;
    y: number;
    h: number;
    phase: number;
    tone: number;
    lean: number;
    puffs: { dx: number; dy: number; r: number }[];
}

interface GrassBlade {
    x: number;
    y: number;
    h: number;
    lean: number;
    phase: number;
    tone: number;
}

interface Wildflower {
    x: number;
    y: number;
    r: number;
    color: string;
}

interface Pebble {
    x: number;
    y: number;
    rx: number;
    ry: number;
    rot: number;
}

interface Mote {
    x: number;
    y: number;
    r: number;
    speed: number;
    phase: number;
}

interface InconsistentDash {
    x1: number;
    y1: number;
    cx: number;
    cy: number;
    x2: number;
    y2: number;
    width: number;
    alpha: number;
    doubleStroke: boolean;
}

export class PolonskyPirateMapScene {
    private readonly canvas: HTMLCanvasElement;
    private readonly ctx: CanvasRenderingContext2D;
    private readonly eggCount: number;
    private seed: number;

    private W = 0;
    private H = 0;
    private u = 1;
    private dpr = 1;

    // Offscreen static canvas
    private staticLayer!: HTMLCanvasElement;

    // Map geometry (centered on X, subtly tilted/shifted on Y, near edges)
    private mapX = 0;
    private mapY = 0;
    private mapW = 0;
    private mapH = 0;
    private rollW = 30;
    private yOffset = 0;
    private isoScaleY = 0.91;
    private mapShift = 0;

    // 6 natural empty patches blended seamlessly with the background
    private emptyPatches: EmptyPatch[] = [];

    // Winding left-to-right inconsistent red dashes + large messy "X marks the spot"
    private journeyPts: [number, number][] = [];
    private redDashes: InconsistentDash[] = [];
    private treasurePos: [number, number] = [0, 0];
    private giantXRadius = 56;
    private redXStrokes: InconsistentDash[] = [];

    // Live elements
    private trees: Tree[] = [];
    private grassBlades: GrassBlade[] = [];
    private wildflowers: Wildflower[] = [];
    private pebbles: Pebble[] = [];
    private easterEggs: EasterEgg[] = [];
    private motes: Mote[] = [];

    // Loop state
    private raf = 0;
    private last = 0;
    private time = 0;
    private resizeTimer = 0;
    private running = false;
    // screen info
    private screenW = 0;
    private screenH = 0;
    private rotated = false;

    //relics
    private relics: Relic[] = [];
    private relicSprites: HTMLCanvasElement[] = [];
    private collected = new Set<number>();
    private rose = { x: 0, y: 0, r: 0 };
    private hintOn = false;
    private hintStart = 0;

    onLayout?: () => void; // the page re-measures the click targets when this fires
    constructor(canvas: HTMLCanvasElement, seed = 42, easterEggCount = MAX_EASTER_EGGS) {
        this.canvas = canvas;
        this.seed = seed;
        this.eggCount = clamp(Math.round(easterEggCount), 0, MAX_EASTER_EGGS);
        const ctx = canvas.getContext("2d");
        if (!ctx) throw new Error("2D canvas not supported");
        this.ctx = ctx;
    }

    // =========================================================================
    // Public API
    // =========================================================================
    start(): void {
        if (this.running) return;
        this.running = true;
        this.resize();
        window.addEventListener("resize", this.onResize);

        const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
        if (reduce) {
            this.draw(0);
            return;
        }

        const loop = (now: number): void => {
            this.raf = requestAnimationFrame(loop);
            if (this.last === 0) this.last = now;
            this.time += Math.min(0.05, (now - this.last) / 1000);
            this.last = now;
            this.draw(this.time);

        };
        this.raf = requestAnimationFrame(loop);
    }

    stop(): void {
        this.running = false;
        cancelAnimationFrame(this.raf);
        window.removeEventListener("resize", this.onResize);
        window.clearTimeout(this.resizeTimer);
    }

    reseed(seed: number): void {
        this.seed = seed;
        this.resize();
    }

    /** Returns the spawned hunt Easter eggs (at most 10). */
    getEasterEggs(): ReadonlyArray<EasterEgg> {
        return this.easterEggs;
    }

    /** Returns the 6 blended empty patches reserved for clean overlays. */
    getEmptyPatches(): ReadonlyArray<EmptyPatch> {
        return this.emptyPatches;
    }
    /** Converts a point in scene space (e.g. an egg's x, y) to real screen pixels. */
    private toScreen(x: number, y: number): [number, number] {
        return this.rotated ? [this.screenW - y, x] : [x, y];
    }
    setCollectedRelics(ids: ReadonlyArray<number>): void {
        this.collected = new Set(ids);
        this.draw(this.time);
    }

    setRelicHint(on: boolean): void {
        this.hintOn = on;
        this.hintStart = this.time;
        this.draw(this.time);
    }
    getHuntTargets(): HuntTargets {
        // stage 1: the lavender square, centred on the red X
        const [tx, ty] = this.toScreen(this.treasurePos[0], this.treasurePos[1]);
        const hw = this.giantXRadius * 1.6;
        const hh = this.giantXRadius * 1.4;
        const w = (this.rotated ? hh : hw) * 2;
        const h = (this.rotated ? hw : hh) * 2;

        // stage 2: the six relics
        const relics = this.relics.map((rl) => {
            const [x, y] = this.toScreen(rl.x, rl.y);
            return { id: rl.id, kind: rl.kind, x, y, r: rl.r * 1.25 };
        });

        // stage 3: the rose is upside down, so W is on the right, N at the bottom, S on top, E on the left
        const d = this.rose.r * 1.5;
        const letters: { letter: "N" | "E" | "S" | "W"; order: number; dx: number; dy: number }[] = [
            { letter: "W", order: 1, dx: d, dy: 0 },
            { letter: "N", order: 2, dx: 0, dy: d },
            { letter: "S", order: 3, dx: 0, dy: -d },
            { letter: "E", order: 4, dx: -d, dy: 0 },
        ];
        const compass = letters.map((l) => {
            const [px, py] = this.toYPlane(this.rose.x + l.dx, this.rose.y + l.dy);
            const [x, y] = this.toScreen(px, py);
            return { letter: l.letter, order: l.order, x, y, r: Math.max(20, this.rose.r * 0.55) };
        });

        return { lavender: { x: tx - w / 2, y: ty - h / 2, w, h }, relics, compass };
    }
    resize(): void {
        const sw = Math.max(320, Math.round(this.canvas.clientWidth || window.innerWidth));
        const sh = Math.max(320, Math.round(this.canvas.clientHeight || window.innerHeight));
        this.screenW = sw;
        this.screenH = sh;

        // narrow and taller than wide (phones, small tablets held upright): lay the map on its side
        this.rotated = sw <= MEDIUM_BREAKPOINT && sh > sw;

        // W and H are the size of the "virtual" landscape space the scene is built and drawn in.
        // When rotated they are the screen's height and width swapped.
        this.W = this.rotated ? sh : sw;
        this.H = this.rotated ? sw : sh;

        this.dpr = Math.min(window.devicePixelRatio || 1, 2);
        this.u = clamp(Math.sqrt(this.W * this.H) / 820, 0.65, 2.2);
        this.canvas.width = Math.round(sw * this.dpr);
        this.canvas.height = Math.round(sh * this.dpr);
        this.build();
        this.draw(this.time);
        this.onLayout?.();
    }

    private onResize = (): void => {
        window.clearTimeout(this.resizeTimer);
        this.resizeTimer = window.setTimeout(() => this.resize(), 150);
    };

    /** Maps a point into the Y-tilted view while keeping X strictly centered. */
    private toYPlane(x: number, y: number): [number, number] {
        const cy = this.mapY + this.mapH * 0.5;
        return [x, cy + (y - cy) * this.isoScaleY + this.yOffset];
    }

    // =========================================================================
    // Build geometry & static layer
    // =========================================================================
    private build(): void {
        const { W, H, u } = this;
        const rng = mulberry32(this.seed);
        const nGrass = makeNoise2D(rng);

        this.isoScaleY = 0.91;
        this.yOffset = clamp(10 * u, 6, 18);

        // Extends to just before the edges of the page, centered on X
        this.mapShift = Math.round(clamp(H * 0.036, 12, 44)); // about 30px, was about 50
        const marginX = clamp(Math.min(W * 0.018, 14 * u), 6, 22);
        const marginY = clamp(Math.min(H * 0.035, 24 * u), 10, 36);
        this.mapW = Math.max(180, W - marginX * 2);
        this.mapH = Math.max(180, H - marginY * 2);
        this.mapX = (W - this.mapW) * 0.5;
        this.mapY = marginY + this.mapShift;
        this.rollW = clamp(42 * u, 28, 62);

        const sideInset = (18 + 28) * u; // <-- Single control for all horizontal inner margins
        const innerLeft = this.mapX + this.rollW + sideInset;
        const innerRight = this.mapX + this.mapW - this.rollW - sideInset;
        const innerTop = this.mapY + 15 * u;
        const innerBottom = this.mapY + this.mapH - 14 * u;

        // 1. 6 natural empty patches (blended with background)
        const patchAnchors: [number, number][] = [
            [0.24, 0.34],
            [0.5, 0.3],
            [0.76, 0.36],
            [0.26, 0.68],
            [0.5, 0.72],
            [0.74, 0.66],
        ];
        this.emptyPatches = patchAnchors.slice(0, EMPTY_PATCH_COUNT).map(([ax, ay], idx) => {
            const rawX = lerp(innerLeft, innerRight, ax) + between(rng, -18, 18) * u;
            const rawY = lerp(innerTop, innerBottom, ay) + between(rng, -14, 14) * u;
            const [px, py] = this.toYPlane(rawX, rawY);
            return {
                id: idx + 1,
                x: px,
                y: py,
                rx: clamp(Math.min(W, H) * 0.125, 76 * u, 165 * u),
                ry: clamp(Math.min(H, W) * 0.095, 58 * u, 125 * u),
            };
        });

        // 2. Winding left-to-right inconsistent red dashes -> giant messy X
        this.buildLoopedRedJourney(rng, innerLeft, innerRight, innerTop, innerBottom);

        // 3. Head-on treasure-map trees throughout the field
        this.trees = [];
        const wantTrees = clamp(Math.round((this.mapW * this.mapH) / 30000), 15, 22);
        const fieldPadY = 58 * u;
        for (let tries = 0; tries < wantTrees * 45 && this.trees.length < wantTrees; tries++) {
            const rawX = between(rng, innerLeft, innerRight);
            const rawY = between(rng, innerTop + fieldPadY, innerBottom - fieldPadY);
            const [tx, ty] = this.toYPlane(rawX, rawY);
            if (this.inEmptyPatch(tx, ty, 24 * u)) continue;
            if (this.nearRedMarkings(tx, ty, 52 * u)) continue;
            if (this.trees.some((t) => Math.hypot(t.x - tx, t.y - ty) < 58 * u)) continue;
            this.trees.push(this.makeHeadOnTree(rng, tx, ty, between(rng, 28, 38) * u));
        }
        this.trees.sort((a, b) => a.y - b.y);

        // 4. Grass triplets across the field (fewer clusters since each is 3 blades)
        this.grassBlades = [];
        const wantTriplets = clamp(Math.round((this.mapW * this.mapH) / 24000), 28, 82);
        for (let tries = 0; tries < wantTriplets * 12 && this.grassBlades.length < wantTriplets; tries++) {
            const rawX = between(rng, innerLeft + 14 * u, innerRight - 14 * u);
            const rawY = between(rng, innerTop + 16 * u, innerBottom - 12 * u);
            const [gx, gy] = this.toYPlane(rawX, rawY);
            if (this.inEmptyPatch(gx, gy, 10 * u)) continue;
            if (this.grassBlades.some((g) => Math.hypot(g.x - gx, g.y - gy) < 22 * u)) continue;
            this.grassBlades.push({
                x: gx,
                y: gy,
                h: between(rng, 10, 18) * u,
                lean: between(rng, -3.5, 3.5) * u,
                phase: rng() * TAU,
                tone: between(rng, 0.88, 1.12),
            });
        }

        this.wildflowers = [];
        const flowerColors = ["#f4d35e", "#ee964b", "#f78ca2", "#e8eef5", "#b892ff"];
        const wantFlowers = clamp(Math.round((this.mapW * this.mapH) / 36000), 18, 52);
        for (let tries = 0; tries < wantFlowers * 14 && this.wildflowers.length < wantFlowers; tries++) {
            const rawX = between(rng, innerLeft + 16 * u, innerRight - 16 * u);
            const rawY = between(rng, innerTop + 16 * u, innerBottom - 12 * u);
            const [fx, fy] = this.toYPlane(rawX, rawY);
            if (this.inEmptyPatch(fx, fy, 10 * u)) continue;
            this.wildflowers.push({
                x: fx,
                y: fy,
                r: between(rng, 3.2, 6.2) * u,
                color: flowerColors[Math.floor(rng() * flowerColors.length)],
            });
        }

        this.pebbles = [];
        const wantPebbles = clamp(Math.round((this.mapW * this.mapH) / 45000), 14, 20);
        for (let tries = 0; tries < wantPebbles * 12 && this.pebbles.length < wantPebbles; tries++) {
            const rawX = between(rng, innerLeft + 16 * u, innerRight - 16 * u);
            const rawY = between(rng, innerTop + 16 * u, innerBottom - 12 * u);
            const [px, py] = this.toYPlane(rawX, rawY);
            if (this.inEmptyPatch(px, py, 8 * u)) continue;
            const rx = between(rng, 4, 9) * u;
            this.pebbles.push({
                x: px,
                y: py,
                rx,
                ry: rx * between(rng, 0.55, 0.8),
                rot: between(rng, 0, Math.PI),
            });
        }

        // 5. Hunt Easter eggs (MAX 10): >= 125px from red markings
        this.easterEggs = [];
        const kinds: EasterEggKind[] = [
            "compass",
            "coin",
            "feather",
            "acorn",
            "lantern",
            "bottle",
            "key",
            "shell",
            "star",
            "clover",
        ];
        for (let i = 0; i < this.eggCount; i++) {
            let ex = 0;
            let ey = 0;
            let placed = false;

            for (let attempt = 0; attempt < 300; attempt++) {
                const rawX = between(rng, innerLeft + 18 * u, innerRight - 18 * u);
                const rawY = between(rng, this.mapY + 21 * u, this.mapY + this.mapH - 21 * u);
                const [candX, candY] = this.toYPlane(rawX, rawY);
                if (this.nearRedMarkings(candX, candY, RED_MARKING_CLEARANCE_PX)) continue;
                if (this.underAnyTree(candX, candY, 14 * u)) continue;
                if (this.easterEggs.some((e) => Math.hypot(e.x - candX, e.y - candY) < 48 * u)) continue;
                ex = candX;
                ey = candY;
                placed = true;
                break;
            }

            if (!placed) {
                for (let gx = this.mapX + 24 * u; gx <= this.mapX + this.mapW - 24 * u && !placed; gx += 36 * u) {
                    for (let gy = this.mapY + 24 * u; gy <= this.mapY + this.mapH - 24 * u && !placed; gy += 36 * u) {
                        const [candX, candY] = this.toYPlane(gx, gy);
                        if (!this.nearRedMarkings(candX, candY, RED_MARKING_CLEARANCE_PX)) {
                            ex = candX;
                            ey = candY;
                            placed = true;
                        }
                    }
                }
            }

            this.easterEggs.push({
                id: i + 1,
                kind: kinds[i % kinds.length],
                x: ex,
                y: ey,
                r: clamp(15 * u, 11, 23),
                rot: between(rng, -0.3, 0.3),
                phase: rng() * TAU,
                onMap: ex > this.mapX + this.rollW && ex < this.mapX + this.mapW - this.rollW,
            });
        }
        this.relics = RELIC_SPOTS.map((s, i) => {
            const r = clamp(15 * u, 11, 23);
            return { id: i + 1, kind: s.kind, x: (s.x / RELIC_REF_W) * W, y: (s.y / RELIC_REF_H) * H + this.mapShift, r, size: Math.ceil(r * 3.2), phase: i * 1.3 };
        });
        this.relicSprites = this.relics.map((rl) => this.makeRelicSprite(rl));
        this.motes = Array.from({ length: 16 }, (_, i) => ({
            x: hash(i * 3.7 + this.seed) * W,
            y: hash(i * 7.1 + this.seed) * H,
            r: (1.2 + hash(i * 1.9) * 1.5) * u,
            speed: (4 + hash(i * 5.3) * 6) * u,
            phase: hash(i * 2.3) * TAU,
        }));

        this.buildStaticLayer(rng, nGrass);
    }
    // =========================================================================
    // Draw loop (dynamic layers)
    // =========================================================================
    /** A small picture of each relic (green-tinted, as on the map), for the scroll. */
    getRelicIcons(): Record<string, string> {
        const out: Record<string, string> = {};
        this.relics.forEach((rl, i) => {
            out[rl.kind] = this.relicSprites[i].toDataURL("image/png");
        });
        return out;
    }
    draw(t: number): void {
        const c = this.ctx;
        const { W, H, dpr } = this;
        c.setTransform(dpr, 0, 0, dpr, 0, 0);
        c.clearRect(0, 0, this.screenW, this.screenH); // clear in real screen space

        // turn the virtual landscape scene a quarter turn onto the portrait screen:
        // virtual (x, y) lands at screen (screenW - y, x)
        if (this.rotated) {
            c.translate(this.screenW, 0);
            c.rotate(Math.PI / 2);
        }

        c.drawImage(this.staticLayer, 0, 0, W, H);

        for (const p of this.pebbles) {
            this.drawPebble(c, p);
        }
        for (const b of this.grassBlades) {
            this.drawGrassTriplet(c, b, t);
        }
        for (const f of this.wildflowers) {
            this.drawWildflower(c, f);
        }

        for (const egg of this.easterEggs) {
            this.drawEasterEgg(c, egg, t);
        }

        for (const tree of this.trees) {
            this.drawHeadOnTree(c, tree, t);
        }
        if (this.hintOn) this.drawRelicGlimmer(c, t);
        for (let i = 0; i < this.relics.length; i++) {
            const rl = this.relics[i];
            if (this.collected.has(rl.id)) continue;
            c.save();
            c.translate(rl.x, rl.y);
            if (this.rotated) c.rotate(-Math.PI / 2);
            c.globalAlpha = 0.9 + 0.1 * Math.sin(t * 2.1 + rl.phase);
            c.drawImage(this.relicSprites[i], -rl.size / 2, -rl.size / 2, rl.size, rl.size);
            c.restore();
        }
        this.drawMotes(c, t);
        this.drawVignette(c);
    }

    private drawRelicGlimmer(c: CanvasRenderingContext2D, t: number): void {
        const fade = clamp((t - this.hintStart) / 2.5, 0, 1); // eases in over 2.5 seconds
        for (const rl of this.relics) {
            if (this.collected.has(rl.id)) continue;
            for (let k = 0; k < 2; k++) {
                const seed = rl.id * 31 + k * 7.7;
                const cycle = 1.4 + hash(seed) * 1.6;               // seconds per twinkle
                const shifted = t + hash(seed + 1) * cycle;
                const ph = (shifted % cycle) / cycle;               // 0..1 through this twinkle
                const life = Math.sin(ph * Math.PI);                // fades in, then out
                const n = Math.floor(shifted / cycle);              // each twinkle appears at a fresh spot
                const ang = hash(seed + n * 13.1) * TAU;
                const dist = rl.r * (0.3 + hash(seed + n * 5.3) * 1.5);
                const x = rl.x + Math.cos(ang) * dist;
                const y = rl.y + Math.sin(ang) * dist - ph * 6 * this.u; // drifts upward as it fades
                const size = (.3 + hash(seed + 3) * 2.6) * this.u * (0.6 + 0.4 * life);
                const a = life * fade;
                if (a < 0.02) continue;

                const halo = c.createRadialGradient(x, y, 0, x, y, size * 3);
                halo.addColorStop(0, `rgba(255, 250, 200, ${0.55 * a})`);
                halo.addColorStop(1, "rgba(255, 250, 200, 0)");
                c.fillStyle = halo;
                c.beginPath();
                c.arc(x, y, size * 3, 0, TAU);
                c.fill();

                c.fillStyle = `rgba(255, 255, 235, ${0.95 * a})`; // four-point sparkle
                c.beginPath();
                c.moveTo(x, y - size * 1.8);
                c.lineTo(x + size * 0.4, y - size * 0.4);
                c.lineTo(x + size * 1.8, y);
                c.lineTo(x + size * 0.4, y + size * 0.4);
                c.lineTo(x, y + size * 1.8);
                c.lineTo(x - size * 0.4, y + size * 0.4);
                c.lineTo(x - size * 1.8, y);
                c.lineTo(x - size * 0.4, y - size * 0.4);
                c.closePath();
                c.fill();
            }
        }
    }
    private buildLoopedRedJourney(
        rng: RNG,
        innerLeft: number,
        innerRight: number,
        innerTop: number,
        innerBottom: number,
    ): void {
        const { mapW, mapH, u } = this;
        const innerH = innerBottom - innerTop;
        const midY = (innerTop + innerBottom) * 0.5;
        const padY = 16 * u;
        const leftX = innerLeft + between(rng, 0, 14) * u;
        const rightX = innerRight - between(rng, 10, 26) * u;
        const spanX = Math.max(80, rightX - leftX);

        // 1. Roaming route: anchors that swing between the top, middle and bottom of the map,
        //    each a random distance (up to ~40% of the map height) away from the one before, so the trail
        //    wanders across the whole sheet (left to right overall) instead of hugging the middle.
        const anchorCount = clamp(Math.round(spanX / (150 * u)), 6, 10);
        const route: { p: [number, number]; anchor: boolean }[] = [];
        let prevY = between(rng, innerTop + padY, innerBottom - padY);
        for (let i = 0; i < anchorCount; i++) {
            const f = i / (anchorCount - 1);
            const edge = i === 0 || i === anchorCount - 1;
            const ax = lerp(leftX, rightX, f) + (edge ? 0 : between(rng, -0.3, 0.3) * (spanX / anchorCount));
            // how big a swing this step must make (random, so some steps are gentle and some are big)
            const minSwing = innerH * between(rng, 0.15, 0.4);
            let ay = between(rng, innerTop + padY, innerBottom - padY);
            for (let tries = 0; tries < 14 && Math.abs(ay - prevY) < minSwing; tries++) {
                ay = between(rng, innerTop + padY, innerBottom - padY);
            }
            route.push({ p: [ax, ay], anchor: true });
            prevY = ay;

            // extra detour point between anchors for extra S-bends
            if (i < anchorCount - 1 && rng() < 0.6) {
                const nx = lerp(leftX, rightX, (i + 0.5) / (anchorCount - 1));
                const ny = clamp(
                    (ay + prevY) * 0.5 + between(rng, -0.2, 0.2) * innerH,
                    innerTop + padY,
                    innerBottom - padY,
                );
                route.push({ p: [nx, ny], anchor: false });
            }
        }

        // 2. Pick 1-2 anchors (not the first or last, at least 3 route points apart) to carry the loops
        const loopCount = rng() < 0.5 ? 1 : 2;
        const candidates = route.map((r, i) => i).filter((i) => route[i].anchor && i > 0 && i < route.length - 1);
        const loopAt = new Set<number>();
        for (let tries = 0; tries < 40 && loopAt.size < loopCount && candidates.length > 0; tries++) {
            const pick = candidates[Math.floor(rng() * candidates.length)];
            if ([...loopAt].every((j) => Math.abs(j - pick) >= 3)) loopAt.add(pick);
        }

        // 3. Turn the route into knots (a point + a direction). Loop anchors become an entry knot and
        //    an exit knot with the loop curve in between.
        interface Knot {
            p: [number, number];
            t: [number, number];
            arc?: (s: number) => [number, number]; // set on a loop's entry knot
            plain: boolean;
        }
        const knots: Knot[] = [];
        route.forEach((r, idx) => {
            if (!loopAt.has(idx)) {
                knots.push({ p: r.p, t: [0, 0], plain: true });
                return;
            }
            // Elongated loop-de-loop (stretch of a prolate trochoid): the line runs forward, curls
            // up and back over itself, crosses its own path and carries on forward.
            const baseY = r.p[1];
            let dir: 1 | -1 = baseY < midY ? 1 : -1; // hang down from the upper half, rise from the lower half
            let room = dir > 0 ? innerBottom - baseY - 8 * u : baseY - innerTop - 8 * u;
            if (room < 46 * u) {
                dir = (dir * -1) as 1 | -1;
                room = dir > 0 ? innerBottom - baseY - 8 * u : baseY - innerTop - 8 * u;
            }
            const loopH = Math.min(clamp(innerH * between(rng, 0.38, 0.55), 46 * u, 150 * u), room);
            const C = loopH / 2; // vertical radius
            const B = C * LOOP_WIDTH_RATIO * between(rng, 0.85, 1.15); // horizontal radius
            const A = B * LOOP_ADVANCE; // forward drift per radian
            const cx = clamp(r.p[0], innerLeft + Math.PI * A + B + 12 * u, innerRight - Math.PI * A - B - 12 * u);
            const arc = (s: number): [number, number] => [
                cx + A * s - B * Math.sin(s),
                baseY + dir * C * (1 + Math.cos(s)),
            ];
            knots.push({ p: arc(-Math.PI), t: [0, 0], arc, plain: false });
            knots.push({ p: arc(Math.PI), t: [0, 0], plain: false });
        });

        // directions: smooth (Catmull-Rom style) at ordinary knots, horizontal at loop entry/exit
        const minForward = (spanX / anchorCount) * 0.5;
        knots.forEach((k, j) => {
            const prev = knots[Math.max(j - 1, 0)].p;
            const next = knots[Math.min(j + 1, knots.length - 1)].p;
            if (k.plain) {
                k.t = [Math.max((next[0] - prev[0]) * 0.5, minForward), (next[1] - prev[1]) * 0.5];
            } else {
                const chord = Math.hypot(k.p[0] - (k.arc ? prev[0] : next[0]), k.p[1] - (k.arc ? prev[1] : next[1]));
                k.t = [clamp(chord * 0.5, 30 * u, 200 * u), 0];
            }
        });

        // 4. Build one continuous invisible spine through the knots (no disconnected joints)
        const rawSpine: [number, number][] = [];
        const pushPoint = (pt: [number, number]): void => {
            const prev = rawSpine[rawSpine.length - 1];
            if (!prev || Math.hypot(pt[0] - prev[0], pt[1] - prev[1]) > 0.25) {
                rawSpine.push(pt);
            }
        };
        // Hermite cubic: matches exact position AND direction at both ends
        const appendHermite = (
            p0: [number, number],
            t0: [number, number],
            p1: [number, number],
            t1: [number, number],
            samples: number,
        ): void => {
            for (let k = 0; k <= samples; k++) {
                const s = k / samples;
                const s2 = s * s;
                const s3 = s2 * s;
                const h00 = 2 * s3 - 3 * s2 + 1;
                const h10 = s3 - 2 * s2 + s;
                const h01 = -2 * s3 + 3 * s2;
                const h11 = s3 - s2;
                pushPoint([
                    h00 * p0[0] + h10 * t0[0] + h01 * p1[0] + h11 * t1[0],
                    h00 * p0[1] + h10 * t0[1] + h01 * p1[1] + h11 * t1[1],
                ]);
            }
        };
        for (let j = 0; j < knots.length - 1; j++) {
            const a = knots[j];
            const b = knots[j + 1];
            if (a.arc) {
                const arcSamples = 72;
                for (let s = 0; s <= arcSamples; s++) {
                    pushPoint(a.arc(lerp(-Math.PI, Math.PI, s / arcSamples)));
                }
            } else {
                appendHermite(a.p, a.t, b.p, b.t, 28);
            }
        }

        // Project the continuous spine onto the Y-tilted plane
        const projected = rawSpine.map(([px, py]) => this.toYPlane(px, py));

        // 2. Resample by uniform arc length so dashes overlay smoothly across curves and loops
        const cumLen: number[] = [0];
        for (let i = 1; i < projected.length; i++) {
            cumLen.push(
                cumLen[i - 1] +
                Math.hypot(projected[i][0] - projected[i - 1][0], projected[i][1] - projected[i - 1][1]),
            );
        }
        const totalLen = cumLen[cumLen.length - 1] || 1;
        const stepPx = Math.max(4, 6 * u);
        const sampleCount = Math.max(24, Math.round(totalLen / stepPx));

        const pts: [number, number][] = [];
        let segIdx = 0;
        for (let s = 0; s <= sampleCount; s++) {
            const targetDist = (totalLen * s) / sampleCount;
            while (segIdx < cumLen.length - 2 && cumLen[segIdx + 1] < targetDist) {
                segIdx++;
            }
            const d0 = cumLen[segIdx];
            const d1 = cumLen[segIdx + 1];
            const f = d1 > d0 ? (targetDist - d0) / (d1 - d0) : 0;
            pts.push([
                lerp(projected[segIdx][0], projected[segIdx + 1][0], f),
                lerp(projected[segIdx][1], projected[segIdx + 1][1], f),
            ]);
        }

        this.journeyPts = pts;
        this.treasurePos = pts[pts.length - 1];

        // 3. Overlay shorter, curved red strokes along the continuous invisible spine
        this.redDashes = [];
        let idx = 1;
        while (idx < pts.length - 2) {
            const dashSpan = between(rng, 1.35, 3.1);
            const endIdx = Math.min(pts.length - 1, Math.round(idx + dashSpan));
            const [x1, y1] = pts[idx];
            const [x2, y2] = pts[endIdx];
            const mx = (x1 + x2) * 0.5;
            const my = (y1 + y2) * 0.5;
            const dx = x2 - x1;
            const dy = y2 - y1;
            const len = Math.hypot(dx, dy) || 1;
            const nx = -dy / len;
            const ny = dx / len;

            const extraCurve = rng() < 0.45 ? between(rng, -6.5, 6.5) : between(rng, -3, 3);
            const bend = (between(rng, -5, 5) + extraCurve) * u;

            this.redDashes.push({
                x1: x1 + between(rng, -1.4, 1.4) * u,
                y1: y1 + between(rng, -1.4, 1.4) * u,
                cx: mx + nx * bend + between(rng, -2, 2) * u,
                cy: my + ny * bend + between(rng, -2, 2) * u,
                x2: x2 + between(rng, -1.4, 1.4) * u,
                y2: y2 + between(rng, -1.4, 1.4) * u,
                width: between(rng, 6.2, 10.5) * u,
                alpha: between(rng, 0.78, 0.96),
                doubleStroke: rng() < 0.55,
            });

            const gapSpan = between(rng, 1.4, 3.8);
            idx = Math.round(endIdx + gapSpan);
        }

        // 4. Compact messy red "X marks the spot" at the end of the spine
        const [tx, ty] = this.treasurePos;
        this.giantXRadius = clamp(Math.min(mapW, mapH) * 0.082, 34 * u, 68 * u);
        const xr = this.giantXRadius;
        this.redXStrokes = [];

        const diags: [[number, number], [number, number]][] = [
            [
                [tx - xr, ty - xr * 0.85],
                [tx + xr, ty + xr * 0.85],
            ],
            [
                [tx + xr, ty - xr * 0.85],
                [tx - xr, ty + xr * 0.85],
            ],
        ];

        for (const [[ax, ay], [bx, by]] of diags) {
            const mx = (ax + bx) * 0.5;
            const my = (ay + by) * 0.5;
            const dx = bx - ax;
            const dy = by - ay;
            const len = Math.hypot(dx, dy) || 1;
            const nx = -dy / len;
            const ny = dx / len;

            this.redXStrokes.push({
                x1: ax,
                y1: ay,
                cx: mx + nx * between(rng, -6, 6) * u,
                cy: my + ny * between(rng, -6, 6) * u,
                x2: bx,
                y2: by,
                width: clamp(11.5 * u, 8, 18),
                alpha: 0.94,
                doubleStroke: true,
            });

            this.redXStrokes.push({
                x1: ax + between(rng, -4, 4) * u,
                y1: ay + between(rng, -4, 4) * u,
                cx: mx + nx * between(rng, -9, 9) * u,
                cy: my + ny * between(rng, -9, 9) * u,
                x2: bx + between(rng, -4, 4) * u,
                y2: by + between(rng, -4, 4) * u,
                width: clamp(5.8 * u, 3.5, 9),
                alpha: 0.48,
                doubleStroke: false,
            });
        }
    }

    private inEmptyPatch(x: number, y: number, pad: number): boolean {
        for (const p of this.emptyPatches) {
            const dx = (x - p.x) / (p.rx + pad);
            const dy = (y - p.y) / (p.ry + pad);
            if (dx * dx + dy * dy <= 1) return true;
        }
        return false;
    }
    private underAnyTree(px: number, py: number, pad: number): boolean {
        for (const tree of this.trees) {
            // Check base / trunk shadow area
            if (Math.hypot(px - tree.x, py - tree.y) < tree.h * 0.36 + pad) {
                return true;
            }
            // Check each head-on canopy puff (shifted by tree.lean)
            for (const puff of tree.puffs) {
                const puffX = tree.x + tree.lean + puff.dx;
                const puffY = tree.y + puff.dy;
                if (Math.hypot(px - puffX, py - puffY) < puff.r + pad) {
                    return true;
                }
            }
        }
        return false;
    }
    private drawGrassTriplet(
        c: CanvasRenderingContext2D,
        b: { x: number; y: number; h: number; lean: number; phase: number; tone: number },
        t: number,
    ): void {
        const sway = Math.sin(t * 1.4 + b.phase) * 1.8 * this.u;
        const blades = [
            { angle: -0.46, scale: 0.84, color: shade(COMMONS_GRASS.mid, b.tone) },
            { angle: 0.04, scale: 1.0, color: shade(COMMONS_GRASS.sunlit, b.tone) },
            { angle: 0.44, scale: 0.88, color: shade(COMMONS_GRASS.shaded, b.tone) },
        ];

        c.save();
        c.translate(b.x, b.y);
        c.lineCap = "round";

        for (const blade of blades) {
            const h = b.h * blade.scale;
            const tipX = Math.sin(blade.angle) * h + b.lean * 0.65 + sway;
            const tipY = -Math.cos(blade.angle) * h;
            const ctrlX = Math.sin(blade.angle * 0.7) * h * 0.52 + b.lean * 0.35 + sway * 0.45;
            const ctrlY = -Math.cos(blade.angle * 0.7) * h * 0.56;

            c.strokeStyle = css(blade.color, 0.88);
            c.lineWidth = Math.max(1.5, 2 * this.u * blade.scale);
            c.beginPath();
            c.moveTo(0, 0);
            c.quadraticCurveTo(ctrlX, ctrlY, tipX, tipY);
            c.stroke();
        }

        c.restore();
    }
    private nearRedMarkings(px: number, py: number, minDist: number): boolean {
        for (const d of this.redDashes) {
            if (this.pointToSegmentDist(px, py, d.x1, d.y1, d.cx, d.cy) < minDist) return true;
            if (this.pointToSegmentDist(px, py, d.cx, d.cy, d.x2, d.y2) < minDist) return true;
        }
        for (const s of this.redXStrokes) {
            if (this.pointToSegmentDist(px, py, s.x1, s.y1, s.cx, s.cy) < minDist) return true;
            if (this.pointToSegmentDist(px, py, s.cx, s.cy, s.x2, s.y2) < minDist) return true;
        }
        return false;
    }

    private pointToSegmentDist(
        px: number,
        py: number,
        x1: number,
        y1: number,
        x2: number,
        y2: number,
    ): number {
        const vx = x2 - x1;
        const vy = y2 - y1;
        const wx = px - x1;
        const wy = py - y1;
        const lenSq = vx * vx + vy * vy;
        const t = lenSq > 0 ? clamp((wx * vx + wy * vy) / lenSq, 0, 1) : 0;
        const projX = x1 + t * vx;
        const projY = y1 + t * vy;
        return Math.hypot(px - projX, py - projY);
    }
    private makeRelicSprite(rl: Relic): HTMLCanvasElement {
        const spr = document.createElement("canvas");
        spr.width = Math.round(rl.size * this.dpr);
        spr.height = Math.round(rl.size * this.dpr);
        const sc = spr.getContext("2d");
        if (!sc) return spr;
        sc.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
        this.drawEasterEgg(sc, { id: 0, kind: rl.kind, x: rl.size / 2, y: rl.size / 2, r: rl.r, rot: 0, phase: Math.PI / 2, onMap: true }, 0);
        sc.globalCompositeOperation = "source-atop"; // only recolours pixels the egg actually drew
        sc.fillStyle = RELIC_TINT;
        sc.fillRect(0, 0, rl.size, rl.size);
        return spr;
    }
    private makeHeadOnTree(rng: RNG, x: number, y: number, h: number): Tree {
        return {
            x,
            y,
            h,
            phase: rng() * TAU,
            tone: between(rng, 0.88, 1.12),
            lean: between(rng, -0.06, 0.06) * h,
            puffs: [
                { dx: -h * 0.24, dy: -h * 0.58, r: h * 0.24 },
                { dx: h * 0.24, dy: -h * 0.56, r: h * 0.23 },
                { dx: 0, dy: -h * 0.76, r: h * 0.29 },
            ],
        };
    }

    // =========================================================================
    // Static layer: wooden table, roughed-up rolled map, Polonsky Commons
    // =========================================================================
    private buildStaticLayer(rng: RNG, nGrass: (x: number, y: number) => number): void {
        const { W, H, dpr, u, mapX, mapY, mapW, mapH, } = this;
        const layer = document.createElement("canvas");
        layer.width = Math.round(W * dpr);
        layer.height = Math.round(H * dpr);
        const c = layer.getContext("2d");
        if (!c) throw new Error("2D canvas not supported");
        c.setTransform(dpr, 0, 0, dpr, 0, 0);

        // ---- 1. Old planked wooden table ----
        const plankCount = 6;
        const plankH = H / plankCount;
        for (let i = 0; i < plankCount; i++) {
            const py = i * plankH;
            const tone = between(rng, 0.88, 1.12);
            const base = mix(WOOD.dark, WOOD.mid, (i % 2) * 0.4 + 0.3);
            const pGrad = c.createLinearGradient(0, py, 0, py + plankH);
            pGrad.addColorStop(0, css(shade(base, tone * 0.9)));
            pGrad.addColorStop(0.5, css(shade(base, tone * 1.06)));
            pGrad.addColorStop(1, css(shade(base, tone * 0.86)));
            c.fillStyle = pGrad;
            c.fillRect(0, py, W, plankH);

            c.strokeStyle = css(WOOD.grain, 0.26);
            c.lineWidth = 1.1 * u;
            for (let g = 0; g < 6; g++) {
                const gy = py + ((g + 0.5) / 6) * plankH;
                c.beginPath();
                c.moveTo(0, gy);
                c.bezierCurveTo(
                    W * 0.33,
                    gy + between(rng, -6, 6) * u,
                    W * 0.66,
                    gy + between(rng, -6, 6) * u,
                    W,
                    gy + between(rng, -4, 4) * u,
                );
                c.stroke();
            }

            const kx = between(rng, 0.12, 0.88) * W;
            const ky = py + between(rng, 0.25, 0.75) * plankH;
            c.strokeStyle = css(WOOD.grain, 0.32);
            c.beginPath();
            c.ellipse(kx, ky, 14 * u, 4.5 * u, between(rng, -0.15, 0.15), 0, TAU);
            c.stroke();

            c.strokeStyle = css(WOOD.dark, 0.85);
            c.lineWidth = 2 * u;
            c.beginPath();
            c.moveTo(0, py);
            c.lineTo(W, py);
            c.stroke();
        }

        // ---- 2. Roughed-up pirate map (centered on X, subtly tilted/shifted on Y) ----
        c.save();
        this.applyYPlaneTransform(c);

        // one outline shared by the shadow and the paper, so they match
        const outline = this.makeRoughOutline(rng, mapX, mapY, mapW, mapH, u);

        c.fillStyle = "rgba(18, 9, 3, 0.48)";
        this.traceOutline(c, outline, 3 * u, 7 * u);
        c.fill();

        const pGrad = c.createRadialGradient(
            mapX + mapW * 0.5,
            mapY + mapH * 0.5,
            Math.min(mapW, mapH) * 0.15,
            mapX + mapW * 0.5,
            mapY + mapH * 0.5,
            Math.max(mapW, mapH) * 0.72,
        );
        c.fillStyle = pGrad;
        this.traceOutline(c, outline);
        c.fill();

        // aged, slightly burnt edge just inside the outline
        c.save();
        this.traceOutline(c, outline);
        c.clip();
        c.strokeStyle = css(PARCHMENT.shadow, 0.15);
        c.lineWidth = 10 * u;
        c.stroke();
        c.restore();

        c.strokeStyle = css(PARCHMENT.shadow, 0.65);
        c.lineWidth = 2.2 * u;
        this.traceOutline(c, outline);
        c.stroke();

        // ---- 3. Bird's-eye Polonsky Commons field ON the map ----
        const fieldX = mapX + 20;
        const fieldY = mapY + 20;
        const fieldW = mapW - 40;
        const fieldH = mapH - 40;

        // aged paper edge, drawn over the grass so the torn border still shows
        c.save();
        this.traceOutline(c, outline);
        c.clip();
        c.strokeStyle = css(PARCHMENT.shadow, 0.3);
        c.lineWidth = 8 * u;
        c.stroke();
        c.restore();

        c.strokeStyle = css(PARCHMENT.shadow, 0.65);
        c.lineWidth = 2.2 * u;
        this.traceOutline(c, outline);
        c.stroke();

        const grassGrad = c.createLinearGradient(fieldX, fieldY, fieldX + fieldW, fieldY + fieldH);
        grassGrad.addColorStop(0, css(COMMONS_GRASS.sunlit));
        grassGrad.addColorStop(0.55, css(COMMONS_GRASS.mid));
        grassGrad.addColorStop(1, css(COMMONS_GRASS.shaded));
        c.fillStyle = grassGrad;
        c.fillRect(fieldX, fieldY, fieldW, fieldH);

        for (let i = 0; i < 32; i++) {
            const px = fieldX + between(rng, 0, fieldW);
            const py = fieldY + between(rng, 0, fieldH);
            const pr = between(rng, 42, 115) * u;
            const nVal = clamp(0.5 + 0.5 * nGrass(px / W, py / H), 0, 1);
            const patchCol = mix(COMMONS_GRASS.shaded, COMMONS_GRASS.sunlit, nVal);
            const rg = c.createRadialGradient(px, py, 0, px, py, pr);
            rg.addColorStop(0, css(patchCol, 0.3));
            rg.addColorStop(1, css(patchCol, 0));
            c.fillStyle = rg;
            c.beginPath();
            c.arc(px, py, pr, 0, TAU);
            c.fill();
        }

        c.strokeStyle = css(PARCHMENT.ink, 0.14);
        c.lineWidth = 1.2 * u;
        for (let f = 1; f <= 3; f++) {
            const fx = lerp(fieldX, fieldX + fieldW, f / 4);
            c.beginPath();
            c.moveTo(fx, fieldY);
            c.lineTo(fx + between(rng, -8, 8) * u, fieldY + fieldH);
            c.stroke();
        }

        // Defined compass rose in the bottom-left corner of the field
        const roseR = clamp(28 * u, 20, 40);
        const reach = roseR * 1.7;                // how far the outer letters stick out
        const margin = clamp(26 * u, 12, 24);     // clearance from the torn edges
        const roseX = fieldX + margin + reach;
        const roseY = fieldY + fieldH - margin - reach;
        this.rose = { x: roseX, y: roseY, r: roseR };
        c.translate(roseX, roseY);
        // c.rotate(Math.PI);          // whole compass upside down
        c.translate(-roseX, -roseY);

        c.save();
        c.strokeStyle = css(PARCHMENT.ink, 0.84);
        c.lineWidth = 1.2 * u;
        c.beginPath();
        c.arc(roseX, roseY, roseR, 0, TAU);
        c.stroke();

        c.strokeStyle = css(PARCHMENT.ink, 0.82);
        c.lineWidth = 0.9 * u;
        c.beginPath();
        c.arc(roseX, roseY, roseR * 0.72, 0, TAU);
        c.stroke();

        // 4 intercardinal diamond points (NE, SE, SW, NW)
        for (let i = 0; i < 4; i++) {
            const ang = (i * Math.PI) / 2 + Math.PI / 4;
            const tip = roseR * 0.86;
            const base = roseR * 0.22;
            const px = Math.cos(ang + Math.PI / 2) * base;
            const py = Math.sin(ang + Math.PI / 2) * base;
            c.fillStyle = css(PARCHMENT.warm, 0.85);
            c.beginPath();
            c.moveTo(roseX + Math.cos(ang) * tip, roseY + Math.sin(ang) * tip);
            c.lineTo(roseX + px, roseY + py);
            c.lineTo(roseX - px, roseY - py);
            c.closePath();
            c.fill();
            c.stroke();
        }

        // 4 sharp cardinal points (N, E, S, W) with shaded half-facets
        for (let i = 0; i < 4; i++) {
            const ang = (i * Math.PI) / 2 - Math.PI / 2;
            const tip = roseR * 1.18;
            const base = roseR * 0.28;
            const perpX = Math.cos(ang + Math.PI / 2) * base;
            const perpY = Math.sin(ang + Math.PI / 2) * base;
            const tipX = roseX + Math.cos(ang) * tip;
            const tipY = roseY + Math.sin(ang) * tip;

            c.fillStyle = css(PARCHMENT.ink, i === 0 ? 0.82 : 0.86);
            c.beginPath();
            c.moveTo(tipX, tipY);
            c.lineTo(roseX + perpX, roseY + perpY);
            c.lineTo(roseX, roseY);
            c.closePath();
            c.fill();

            c.fillStyle = css(PARCHMENT.base, 0.75);
            c.beginPath();
            c.moveTo(tipX, tipY);
            c.lineTo(roseX - perpX, roseY - perpY);
            c.lineTo(roseX, roseY);
            c.closePath();
            c.fill();

            c.strokeStyle = css(PARCHMENT.ink, 0.82);
            c.lineWidth = 1.1 * u;
            c.beginPath();
            c.moveTo(tipX, tipY);
            c.lineTo(roseX + perpX, roseY + perpY);
            c.lineTo(roseX - perpX, roseY - perpY);
            c.closePath();
            c.stroke();
        }
        // N / E / S / W lettering just outside the points, each turned upside down
        const labels: [string, number][] = [
            ["N", Math.PI / 2],
            ["E", Math.PI],
            ["S", -Math.PI / 2],
            ["W", 0],
        ];
        c.font = `bold ${Math.round(clamp(12 * u, 9, 17))}px Georgia, "Times New Roman", serif`;
        c.textAlign = "center";
        c.textBaseline = "middle";
        for (const [ch, ang] of labels) {
            c.save();
            c.translate(roseX + Math.cos(ang) * roseR * 1.5, roseY + Math.sin(ang) * roseR * 1.5);
            c.rotate(Math.PI); // upside down
            c.fillStyle = css(PARCHMENT.ink, ch === "N" ? 0.88 : 0.88);
            c.fillText(ch, 0, 0);
            c.restore();
        }
        c.restore();

        // ---- 4. Rolled ends with depth & visible ring ends ----
        // this.drawDeepRolledEdge(c, rng, mapX, mapY, rollW, mapH, "left");
        // this.drawDeepRolledEdge(c, rng, mapX + mapW - rollW, mapY, rollW, mapH, "right");

        c.restore();

        // ---- 5. Blend the 6 empty patches naturally into the background ----
        this.drawBlendedEmptyPatches(c);

        // ---- 6. Inconsistent left-to-right red dashes & big messy X ----
        this.drawInconsistentRedJourney(c, rng);

        this.staticLayer = layer;
    }

    private drawBlendedEmptyPatches(c: CanvasRenderingContext2D): void {
        const fieldMid = mix(COMMONS_GRASS.mid, COMMONS_GRASS.sunlit, 0.35);
        for (const patch of this.emptyPatches) {
            c.save();
            c.translate(patch.x, patch.y);
            c.scale(1, patch.ry / patch.rx);
            const g = c.createRadialGradient(0, 0, patch.rx * 0.15, 0, 0, patch.rx);
            g.addColorStop(0, css(fieldMid, 0.55));
            g.addColorStop(0.65, css(COMMONS_GRASS.mid, 0.25));
            g.addColorStop(1, css(COMMONS_GRASS.mid, 0));
            c.fillStyle = g;
            c.beginPath();
            c.arc(0, 0, patch.rx, 0, TAU);
            c.fill();
            c.restore();
        }
    }

    private drawInconsistentRedJourney(c: CanvasRenderingContext2D, rng: RNG): void {
        const u = this.u;
        if (this.journeyPts.length === 0) return;

        const [sx, sy] = this.journeyPts[0];
        c.save();
        c.fillStyle = css(PARCHMENT.crimson, 0.9);
        c.beginPath();
        c.arc(sx, sy, 6.5 * u, 0, TAU);
        c.fill();

        c.lineCap = "round";
        c.lineJoin = "round";

        for (const d of this.redDashes) {
            c.strokeStyle = css(PARCHMENT.crimson, d.alpha);
            c.lineWidth = d.width;
            c.beginPath();
            c.moveTo(d.x1, d.y1);
            c.quadraticCurveTo(d.cx, d.cy, d.x2, d.y2);
            c.stroke();

            if (d.doubleStroke) {
                c.strokeStyle = css(PARCHMENT.crimson, d.alpha * 0.42);
                c.lineWidth = d.width * 0.5;
                c.beginPath();
                c.moveTo(d.x1 + between(rng, -2.5, 2.5) * u, d.y1 + between(rng, -2.5, 2.5) * u);
                c.quadraticCurveTo(
                    d.cx + between(rng, -3.5, 3.5) * u,
                    d.cy + between(rng, -3.5, 3.5) * u,
                    d.x2 + between(rng, -2.5, 2.5) * u,
                    d.y2 + between(rng, -2.5, 2.5) * u,
                );
                c.stroke();
            }
        }

        for (const s of this.redXStrokes) {
            c.strokeStyle = css(PARCHMENT.crimson, s.alpha);
            c.lineWidth = s.width;
            c.beginPath();
            c.moveTo(s.x1, s.y1);
            c.quadraticCurveTo(s.cx, s.cy, s.x2, s.y2);
            c.stroke();
        }

        c.restore();
    }

    private applyYPlaneTransform(c: CanvasRenderingContext2D): void {
        const cy = this.mapY + this.mapH * 0.5;
        c.translate(0, cy + this.yOffset);
        c.scale(1, this.isoScaleY);
        c.translate(0, -cy);
    }

    /**
 * Builds the sheet's outline once (so the shadow and the paper share the same torn edge).
 * Very old paper: gentle waviness, fine fraying, a few small V-shaped rips along the
 * edges and slightly worn corners. All of it is subtle (a few pixels).
 */
    private makeRoughOutline(rng: RNG, x: number, y: number, w: number, h: number, u: number): [number, number][] {
        const step = 7 * u;
        // each side runs clockwise; (nx, ny) points INTO the sheet, so a positive offset bites a notch out
        const sides = [
            { x0: x, y0: y, x1: x + w, y1: y, nx: 0, ny: 1 },
            { x0: x + w, y0: y, x1: x + w, y1: y + h, nx: -1, ny: 0 },
            { x0: x + w, y0: y + h, x1: x, y1: y + h, nx: 0, ny: -1 },
            { x0: x, y0: y + h, x1: x, y1: y, nx: 1, ny: 0 },
        ];
        const pts: [number, number][] = [];
        sides.forEach((sd, si) => {
            const prev = sides[(si + 3) % 4];
            const len = Math.hypot(sd.x1 - sd.x0, sd.y1 - sd.y0);
            const n = Math.max(4, Math.ceil(len / step));
            const ph1 = rng() * TAU;
            const ph2 = rng() * TAU;
            let tearLeft = 0;
            let tearLen = 0;
            let tearDepth = 0;
            for (let k = 0; k < n; k++) {
                const s = k / n;
                // gentle waviness + fine fraying
                let off = Math.sin((s * len) / (70 * u) + ph1) * 1.2 * u + Math.sin((s * len) / (23 * u) + ph2) * 0.8 * u;
                off += (rng() - 0.5) * 1.4 * u;
                // an occasional small V-shaped rip, 3-5 steps long
                if (tearLeft === 0 && k > 2 && k < n - 4 && rng() < 0.025) {
                    tearLen = 3 + Math.floor(rng() * 3);
                    tearLeft = tearLen;
                    tearDepth = between(rng, 3, 6) * u;
                }
                if (tearLeft > 0) {
                    const prog = (tearLen - tearLeft + 0.5) / tearLen;
                    off += tearDepth * (1 - Math.abs(prog * 2 - 1));
                    tearLeft--;
                }
                let px = lerp(sd.x0, sd.x1, s) + sd.nx * off;
                let py = lerp(sd.y0, sd.y1, s) + sd.ny * off;
                if (k === 0) {
                    // worn corner: nibble it inwards along both neighbouring edges
                    const wear = between(rng, 2, 5) * u;
                    px += (sd.nx + prev.nx) * wear;
                    py += (sd.ny + prev.ny) * wear;
                }
                pts.push([px, py]);
            }
        });
        return pts;
    }

    /** Traces a closed outline (optionally shifted) so it can be filled, stroked or used as a clip. */
    private traceOutline(c: CanvasRenderingContext2D, pts: [number, number][], dx = 0, dy = 0): void {
        c.beginPath();
        pts.forEach(([px, py], i) => {
            if (i === 0) c.moveTo(px + dx, py + dy);
            else c.lineTo(px + dx, py + dy);
        });
        c.closePath();
    }

    private drawDeepRolledEdge(
        c: CanvasRenderingContext2D,
        rng: RNG,
        rx: number,
        ry: number,
        rw: number,
        rh: number,
        side: "left" | "right",
    ): void {
        const u = this.u;
        const isLeft = side === "left";

        const shadowGrad = c.createLinearGradient(
            isLeft ? rx + rw * 0.6 : rx + rw * 0.4,
            ry,
            isLeft ? rx + rw + 20 * u : rx - 20 * u,
            ry,
        );
        shadowGrad.addColorStop(0, "rgba(28, 14, 4, 0.34)");
        shadowGrad.addColorStop(0.55, "rgba(28, 14, 4, 0.12)");
        shadowGrad.addColorStop(1, "rgba(28, 14, 4, 0)");
        c.fillStyle = shadowGrad;
        c.fillRect(isLeft ? rx + rw * 0.5 : rx - 20 * u, ry, rw * 0.5 + 20 * u, rh);

        const cylGrad = c.createLinearGradient(rx, ry, rx + rw, ry);
        if (isLeft) {
            cylGrad.addColorStop(0, css(PARCHMENT.shadow));
            cylGrad.addColorStop(0.26, css(PARCHMENT.warm));
            cylGrad.addColorStop(0.62, css(PARCHMENT.base));
            cylGrad.addColorStop(0.88, css(PARCHMENT.edge));
            cylGrad.addColorStop(1, css(PARCHMENT.shadow));
        } else {
            cylGrad.addColorStop(0, css(PARCHMENT.shadow));
            cylGrad.addColorStop(0.12, css(PARCHMENT.edge));
            cylGrad.addColorStop(0.38, css(PARCHMENT.base));
            cylGrad.addColorStop(0.74, css(PARCHMENT.warm));
            cylGrad.addColorStop(1, css(PARCHMENT.shadow));
        }

        c.fillStyle = cylGrad;
        c.beginPath();
        c.roundRect(rx, ry - 4 * u, rw, rh + 8 * u, 8 * u);
        c.fill();

        for (let i = 1; i <= 3; i++) {
            const frac = i / 4;
            const lx = isLeft ? rx + rw * (0.25 + frac * 0.55) : rx + rw * (0.75 - frac * 0.55);
            c.strokeStyle = i === 2 ? "rgba(255, 248, 224, 0.45)" : "rgba(68, 38, 14, 0.36)";
            c.lineWidth = (i === 2 ? 1.4 : 1.1) * u;
            c.beginPath();
            c.moveTo(lx, ry - 2 * u);
            for (let s = 1; s <= 6; s++) {
                const sy = lerp(ry, ry + rh, s / 6);
                c.lineTo(lx + between(rng, -1.2, 1.2) * u, sy);
            }
            c.stroke();
        }

        for (const endY of [ry - 3 * u, ry + rh + 3 * u]) {
            const cx = rx + rw * 0.5;
            const radX = rw * 0.46;
            const radY = 5.5 * u;

            c.fillStyle = css(PARCHMENT.edge);
            c.beginPath();
            c.ellipse(cx, endY, radX, radY, 0, 0, TAU);
            c.fill();

            c.strokeStyle = css(PARCHMENT.shadow, 0.78);
            c.lineWidth = 1.2 * u;
            c.beginPath();
            c.ellipse(cx, endY, radX * 0.68, radY * 0.68, 0, 0, TAU);
            c.stroke();

            c.fillStyle = css(PARCHMENT.shadow, 0.9);
            c.beginPath();
            c.ellipse(cx, endY, radX * 0.36, radY * 0.36, 0, 0, TAU);
            c.fill();
        }
    }



    private drawPebble(c: CanvasRenderingContext2D, p: Pebble): void {
        c.save();
        c.translate(p.x, p.y);
        c.rotate(p.rot);
        c.fillStyle = "rgba(72, 66, 54, 0.55)";
        c.strokeStyle = "rgba(44, 38, 30, 0.5)";
        c.lineWidth = 0.9 * this.u;
        c.beginPath();
        c.ellipse(0, 0, p.rx, p.ry, 0, 0, TAU);
        c.fill();
        c.stroke();
        c.restore();
    }

    private drawWildflower(c: CanvasRenderingContext2D, f: Wildflower): void {
        c.save();
        c.translate(f.x, f.y);
        c.fillStyle = f.color;
        for (let i = 0; i < 5; i++) {
            const a = (i * TAU) / 5;
            c.beginPath();
            c.arc(Math.cos(a) * f.r * 0.55, Math.sin(a) * f.r * 0.55, f.r * 0.42, 0, TAU);
            c.fill();
        }
        c.fillStyle = "#c97a16";
        c.beginPath();
        c.arc(0, 0, f.r * 0.34, 0, TAU);
        c.fill();
        c.restore();
    }

    private drawHeadOnTree(c: CanvasRenderingContext2D, tree: Tree, t: number): void {
        const sway = Math.sin(t * 0.85 + tree.phase) * 0.025;
        const h = tree.h;

        c.save();
        c.translate(tree.x, tree.y);
        c.rotate(sway);

        c.fillStyle = "rgba(18, 42, 18, 0.28)";
        c.beginPath();
        c.ellipse(2 * this.u, 2 * this.u, h * 0.34, h * 0.1, 0, 0, TAU);
        c.fill();

        const tw = h * 0.11;
        c.fillStyle = css(shade(TREE_SHADE.trunkDark, tree.tone));
        c.beginPath();
        c.moveTo(-tw * 0.7, 0);
        c.quadraticCurveTo(tree.lean * 0.4, -h * 0.35, tree.lean - tw * 0.45, -h * 0.62);
        c.lineTo(tree.lean + tw * 0.45, -h * 0.62);
        c.quadraticCurveTo(tree.lean * 0.4 + tw * 0.5, -h * 0.35, tw * 0.7, 0);
        c.closePath();
        c.fill();

        c.fillStyle = css(shade(TREE_SHADE.trunkLight, tree.tone));
        c.beginPath();
        c.moveTo(-tw * 0.35, 0);
        c.quadraticCurveTo(tree.lean * 0.35 - tw * 0.2, -h * 0.35, tree.lean - tw * 0.2, -h * 0.62);
        c.lineTo(tree.lean + tw * 0.12, -h * 0.62);
        c.quadraticCurveTo(tree.lean * 0.35 + tw * 0.1, -h * 0.35, tw * 0.15, 0);
        c.closePath();
        c.fill();

        for (const p of tree.puffs) {
            const px = tree.lean + p.dx;
            const py = p.dy;
            const grad = c.createRadialGradient(
                px - p.r * 0.28,
                py - p.r * 0.32,
                p.r * 0.12,
                px,
                py,
                p.r * 1.08,
            );
            grad.addColorStop(0, css(shade(TREE_SHADE.sunlit, tree.tone)));
            grad.addColorStop(0.58, css(shade(TREE_SHADE.mid, tree.tone)));
            grad.addColorStop(1, css(shade(TREE_SHADE.deep, tree.tone)));
            c.fillStyle = grad;
            c.beginPath();
            c.arc(px, py, p.r, 0, TAU);
            c.fill();

            c.strokeStyle = css(shade(TREE_SHADE.deep, tree.tone), 0.52);
            c.lineWidth = 1.1 * this.u;
            c.stroke();
        }

        c.restore();
    }

    private drawEasterEgg(c: CanvasRenderingContext2D, egg: EasterEgg, t: number): void {
        const pulse = 0.88 + 0.12 * Math.sin(t * 2.1 + egg.phase);
        const r = egg.r;

        c.save();
        c.translate(egg.x, egg.y);
        c.rotate(egg.rot);
        c.globalAlpha = pulse;

        switch (egg.kind) {
            case "coin": {
                c.fillStyle = "#dfb046";
                c.beginPath();
                c.arc(0, 0, r * 0.82, 0, TAU);
                c.fill();
                c.strokeStyle = "#7c521c";
                c.lineWidth = 1.4 * this.u;
                c.stroke();
                c.beginPath();
                c.arc(0, 0, r * 0.56, 0, TAU);
                c.stroke();
                break;
            }
            case "star": {
                c.fillStyle = "#e6be52";
                c.strokeStyle = "#7c521c";
                c.lineWidth = 1.2 * this.u;
                c.beginPath();
                for (let i = 0; i < 10; i++) {
                    const rad = i % 2 === 0 ? r * 0.92 : r * 0.42;
                    const ang = (i * Math.PI) / 5 - Math.PI / 2;
                    if (i === 0) c.moveTo(Math.cos(ang) * rad, Math.sin(ang) * rad);
                    else c.lineTo(Math.cos(ang) * rad, Math.sin(ang) * rad);
                }
                c.closePath();
                c.fill();
                c.stroke();
                break;
            }
            case "compass": {
                c.fillStyle = "#c86d3b";
                c.strokeStyle = "#5c3416";
                c.lineWidth = 1.2 * this.u;
                c.beginPath();
                c.moveTo(0, -r * 0.92);
                c.lineTo(r * 0.32, -r * 0.32);
                c.lineTo(r * 0.92, 0);
                c.lineTo(r * 0.32, r * 0.32);
                c.lineTo(0, r * 0.92);
                c.lineTo(-r * 0.32, r * 0.32);
                c.lineTo(-r * 0.92, 0);
                c.lineTo(-r * 0.32, -r * 0.32);
                c.closePath();
                c.fill();
                c.stroke();
                c.fillStyle = "#f2d68d";
                c.beginPath();
                c.arc(0, 0, r * 0.22, 0, TAU);
                c.fill();
                break;
            }
            case "key": {
                c.strokeStyle = "#c99638";
                c.fillStyle = "#c99638";
                c.lineWidth = 2 * this.u;
                c.beginPath();
                c.arc(-r * 0.42, 0, r * 0.36, 0, TAU);
                c.stroke();
                c.beginPath();
                c.moveTo(-r * 0.06, 0);
                c.lineTo(r * 0.85, 0);
                c.moveTo(r * 0.48, 0);
                c.lineTo(r * 0.48, r * 0.32);
                c.moveTo(r * 0.75, 0);
                c.lineTo(r * 0.75, r * 0.32);
                c.stroke();
                break;
            }
            case "feather": {
                const ang = -0.45;
                const cos = Math.cos(ang);
                const sin = Math.sin(ang);

                const toFeather = (lx: number, ly: number): [number, number] => [
                    lx * cos - ly * sin,
                    lx * sin + ly * cos,
                ];

                // Plume body with a slight taper toward the tip
                const [tipX, tipY] = toFeather(r * 0.88, 0);
                const [baseX, baseY] = toFeather(-r * 0.48, 0);
                const [topCtrlX, topCtrlY] = toFeather(r * 0.16, -r * 0.46);
                const [botCtrlX, botCtrlY] = toFeather(r * 0.16, r * 0.44);

                c.fillStyle = "#e1e1e1";
                c.strokeStyle = "#949494";
                c.lineWidth = 1.2 * this.u;
                c.beginPath();
                c.moveTo(baseX, baseY);
                c.quadraticCurveTo(topCtrlX, topCtrlY, tipX, tipY);
                c.quadraticCurveTo(botCtrlX, botCtrlY, baseX, baseY);
                c.closePath();
                c.fill();
                c.stroke();

                // Two subtle barb lines off the shaft
                c.strokeStyle = "rgba(148, 148, 148, 0.55)";
                c.lineWidth = 0.85 * this.u;
                for (const frac of [-0.15, 0.22]) {
                    const [sx, sy] = toFeather(r * frac, 0);
                    const [ux, uy] = toFeather(r * (frac + 0.14), -r * 0.22);
                    const [dx, dy] = toFeather(r * (frac + 0.14), r * 0.22);
                    c.beginPath();
                    c.moveTo(sx, sy);
                    c.lineTo(ux, uy);
                    c.moveTo(sx, sy);
                    c.lineTo(dx, dy);
                    c.stroke();
                }

                // Stem extending past the base of the feather
                const [stemEndX, stemEndY] = toFeather(-r * 0.96, 0);
                c.strokeStyle = "#949494";
                c.lineWidth = 1.25 * this.u;
                c.lineCap = "round";
                c.beginPath();
                c.moveTo(stemEndX, stemEndY);
                c.lineTo(tipX * 0.92, tipY * 0.92);
                c.stroke();
                break;
            }
            case "clover": {
                c.fillStyle = "#56a352";
                c.strokeStyle = "#2d5e2c";
                c.lineWidth = 1.1 * this.u;
                for (const [lx, ly] of [
                    [-r * 0.34, -r * 0.34],
                    [r * 0.34, -r * 0.34],
                    [-r * 0.34, r * 0.34],
                    [r * 0.34, r * 0.34],
                ]) {
                    c.beginPath();
                    c.arc(lx, ly, r * 0.34, 0, TAU);
                    c.fill();
                    c.stroke();
                }
                break;
            }
            case "acorn": {
                c.fillStyle = "#a86d3b";
                c.strokeStyle = "#543216";
                c.lineWidth = 1.2 * this.u;
                c.beginPath();
                c.arc(0, r * 0.14, r * 0.64, 0, Math.PI);
                c.closePath();
                c.fill();
                c.stroke();
                c.fillStyle = "#5d3a1e";
                c.beginPath();
                c.roundRect(-r * 0.74, -r * 0.24, r * 1.48, r * 0.34, 3 * this.u);
                c.fill();
                c.beginPath();
                c.moveTo(0, -r * 0.24);
                c.lineTo(r * 0.14, -r * 0.56);
                c.stroke();
                break;
            }
            case "shell": {
                c.fillStyle = "#dfb585";
                c.strokeStyle = "#7a522c";
                c.lineWidth = 1.2 * this.u;
                c.beginPath();
                c.arc(0, r * 0.25, r * 0.76, Math.PI, 0);
                c.closePath();
                c.fill();
                c.stroke();
                for (const ang of [-0.9, -0.45, 0, 0.45, 0.9]) {
                    c.beginPath();
                    c.moveTo(0, r * 0.25);
                    c.lineTo(Math.sin(ang) * r * 0.72, r * 0.25 - Math.cos(ang) * r * 0.72);
                    c.stroke();
                }
                break;
            }
            case "lantern": {
                c.fillStyle = "#e8c96b";
                c.strokeStyle = "#6e4718";
                c.lineWidth = 1.3 * this.u;
                c.beginPath();
                c.roundRect(-r * 0.52, -r * 0.55, r * 1.04, r * 1.15, 4 * this.u);
                c.fill();
                c.stroke();
                c.beginPath();
                c.moveTo(-r * 0.62, -r * 0.55);
                c.lineTo(r * 0.62, -r * 0.55);
                c.moveTo(-r * 0.62, r * 0.6);
                c.lineTo(r * 0.62, r * 0.6);
                c.stroke();
                break;
            }
            case "bottle": {
                c.fillStyle = "#77b89c";
                c.strokeStyle = "#345e4c";
                c.lineWidth = 1.2 * this.u;
                c.beginPath();
                c.roundRect(-r * 0.46, -r * 0.35, r * 0.92, r * 1.15, 5 * this.u);
                c.fill();
                c.stroke();
                c.fillStyle = "#b57c46";
                c.fillRect(-r * 0.22, -r * 0.75, r * 0.44, r * 0.42);
                break;
            }
        }

        c.restore();
    }

    private drawMotes(c: CanvasRenderingContext2D, t: number): void {
        const { W } = this;
        for (const m of this.motes) {
            const mx = ((m.x + t * m.speed) % (W + 40)) - 20;
            const my = m.y + Math.sin(t * 0.8 + m.phase) * 10 * this.u;
            const alpha = 0.22 + 0.18 * Math.sin(t * 1.7 + m.phase);
            c.fillStyle = `rgba(255, 250, 210, ${alpha})`;
            c.beginPath();
            c.arc(mx, my, m.r, 0, TAU);
            c.fill();
        }
    }

    private drawVignette(c: CanvasRenderingContext2D): void {
        const { W, H } = this;
        const g = c.createRadialGradient(
            W * 0.5,
            H * 0.5,
            Math.min(W, H) * 0.44,
            W * 0.5,
            H * 0.5,
            Math.max(W, H) * 0.78,
        );
        g.addColorStop(0, "rgba(14, 8, 4, 0)");
        g.addColorStop(1, "rgba(14, 8, 4, 0.28)");
        c.fillStyle = g;
        c.fillRect(0, 0, W, H);
    }
}

// ===========================================================================
// Convenience helper
// ===========================================================================
export interface PirateMapBackgroundOptions {
    container?: HTMLElement;
    seed?: number;
    easterEggs?: number;
    zIndex?: number;
}

export function mountPirateMapBackground(
    options: PirateMapBackgroundOptions = {},
): { scene: PolonskyPirateMapScene; destroy: () => void } {
    const canvas = document.createElement("canvas");
    Object.assign(canvas.style, {
        position: "fixed",
        top: "0",
        left: "0",
        width: "100%",
        height: "100%",
        zIndex: String(options.zIndex ?? -1),
        pointerEvents: "none",
    });
    (options.container ?? document.body).prepend(canvas);

    const scene = new PolonskyPirateMapScene(
        canvas,
        options.seed ?? 42,
        options.easterEggs ?? MAX_EASTER_EGGS,
    );
    scene.start();

    return {
        scene,
        destroy: () => {
            scene.stop();
            canvas.remove();
        },
    };
}