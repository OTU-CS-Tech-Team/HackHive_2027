"use client";

import {
  CanvasTexture,
  EquirectangularReflectionMapping,
  LinearFilter,
  LinearMipmapLinearFilter,
  SRGBColorSpace,
} from "three";
import type { RoomTheme } from "./roomThemes";

type Style = RoomTheme["style"];

/** Deterministic PRNG so procedural stone veining and grain stay identical across loads. */
function mulberry32(seed: number): () => number {
  let s = seed | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function finalizeTexture(canvas: HTMLCanvasElement, srgb: boolean): CanvasTexture {
  const tex = new CanvasTexture(canvas);
  if (srgb) tex.colorSpace = SRGBColorSpace;
  tex.minFilter = LinearMipmapLinearFilter;
  tex.magFilter = LinearFilter;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

/** Draw organic multi-segment marble veining lines across a canvas. */
function drawMarbleVeins(
  ctx: CanvasRenderingContext2D,
  size: number,
  rand: () => number,
  count: number,
  strokeStyle: string,
  minWidth: number,
  maxWidth: number,
  alpha: number,
) {
  ctx.save();
  ctx.strokeStyle = strokeStyle;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  for (let i = 0; i < count; i += 1) {
    let x = rand() * size;
    let y = rand() * size;
    let angle = (rand() - 0.5) * 0.9 + 0.55;
    const steps = 16 + Math.floor(rand() * 14);
    const stepLen = size / 18;
    ctx.globalAlpha = alpha * (0.45 + rand() * 0.55);
    ctx.lineWidth = minWidth + rand() * (maxWidth - minWidth);
    ctx.beginPath();
    ctx.moveTo(x, y);
    for (let s = 0; s < steps; s += 1) {
      angle += (rand() - 0.5) * 0.52;
      const nx = x + Math.cos(angle) * stepLen;
      const ny = y + Math.sin(angle) * stepLen;
      const cx = (x + nx) / 2 + (rand() - 0.5) * 10;
      const cy = (y + ny) / 2 + (rand() - 0.5) * 10;
      ctx.quadraticCurveTo(cx, cy, nx, ny);
      x = nx;
      y = ny;
    }
    ctx.stroke();
  }
  ctx.restore();
}

/** Add subtle mineral / plaster grain noise over a surface. */
function drawStoneClouds(
  ctx: CanvasRenderingContext2D,
  size: number,
  rand: () => number,
  count: number,
  lightColor: string,
  darkColor: string,
  maxAlpha: number,
) {
  ctx.save();
  for (let i = 0; i < count; i += 1) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 24 + rand() * 90;
    const grad = ctx.createRadialGradient(x, y, 2, x, y, r);
    const color = i % 2 === 0 ? lightColor : darkColor;
    grad.addColorStop(0, color);
    grad.addColorStop(1, "rgba(0,0,0,0)");
    ctx.globalAlpha = maxAlpha * (0.35 + rand() * 0.65);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawRecessedPanel(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  shadowColor: string,
  highlightColor: string,
  innerFill: string,
  bevel = 4,
) {
  ctx.save();
  // Slightly darker recessed interior
  ctx.fillStyle = innerFill;
  ctx.fillRect(x, y, w, h);

  // Outer bevel: top & left recessed shadow
  ctx.fillStyle = shadowColor;
  ctx.fillRect(x, y, w, bevel);
  ctx.fillRect(x, y, bevel, h);

  // Outer bevel: bottom & right warm grazing catch-light
  ctx.fillStyle = highlightColor;
  ctx.fillRect(x, y + h - bevel, w, bevel);
  ctx.fillRect(x + w - bevel, y, bevel, h);

  // Crisp secondary inner moulding inset
  const inset = bevel + 6;
  if (w > inset * 2 + 12 && h > inset * 2 + 12) {
    ctx.strokeStyle = highlightColor;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(x + inset, y + inset, w - inset * 2, h - inset * 2);
  }
  ctx.restore();
}

/**
 * Procedural architectural wall texture:
 * - Vertical depth gradient (darker toward ceiling)
 * - Recessed gallery panels + lower wainscoting + dado rail
 * - Subtle warm gallery spotlight pools washing down from ceiling track lights
 */
export function createWallTexture(style: Style): CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const size = 512;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  const rand = mulberry32(style === "grand" ? 20241 : style === "classic" ? 20251 : 20261);

  if (style === "grand") {
    // 2024: Deep burgundy / oxblood (#3a0f16 – #4a1219) with vertical depth gradient
    const bg = ctx.createLinearGradient(0, 0, 0, size);
    bg.addColorStop(0, "#26070d");
    bg.addColorStop(0.28, "#3e0e18");
    bg.addColorStop(0.72, "#4e131e");
    bg.addColorStop(1, "#2c0910");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, size, size);

    drawStoneClouds(ctx, size, rand, 32, "#6c1928", "#180307", 0.15);

    // Upper recessed gallery panels (3 bays)
    const pad = 26;
    const gap = 18;
    const panelW = (size - pad * 2 - gap * 2) / 3;
    for (let i = 0; i < 3; i += 1) {
      const px = pad + i * (panelW + gap);
      drawRecessedPanel(
        ctx,
        px,
        54,
        panelW,
        304,
        "rgba(12, 2, 4, 0.62)",
        "rgba(176, 94, 92, 0.25)",
        "rgba(24, 4, 8, 0.22)",
        4,
      );
      // Fine antique gold inner fillet inside panel
      ctx.strokeStyle = "rgba(196, 152, 62, 0.2)";
      ctx.lineWidth = 1.25;
      ctx.strokeRect(px + 13, 67, panelW - 26, 278);
    }

    // Dado / chair rail moulding
    ctx.fillStyle = "#26070c";
    ctx.fillRect(0, 372, size, 12);
    ctx.fillStyle = "rgba(210, 168, 86, 0.28)";
    ctx.fillRect(0, 371, size, 2.5);
    ctx.fillStyle = "rgba(0, 0, 0, 0.55)";
    ctx.fillRect(0, 384, size, 4);

    // Lower wainscoting panels
    for (let i = 0; i < 3; i += 1) {
      const px = pad + i * (panelW + gap);
      drawRecessedPanel(
        ctx,
        px,
        398,
        panelW,
        82,
        "rgba(10, 2, 4, 0.68)",
        "rgba(165, 84, 82, 0.22)",
        "rgba(20, 4, 7, 0.34)",
        3,
      );
    }

    // Soft warm gallery track-light pools washing down the wall
    for (const cx of [size * 0.22, size * 0.5, size * 0.78]) {
      const cone = ctx.createRadialGradient(cx, 54, 6, cx, 185, 200);
      cone.addColorStop(0, "rgba(255, 226, 170, 0.34)");
      cone.addColorStop(0.45, "rgba(255, 198, 126, 0.13)");
      cone.addColorStop(1, "rgba(255, 185, 110, 0)");
      ctx.fillStyle = cone;
      ctx.fillRect(0, 0, size, size);
    }
  } else if (style === "classic") {
    // 2025: Dark slate navy (#1c2333 – #232b3d) with heritage panelling & wainscoting
    const bg = ctx.createLinearGradient(0, 0, 0, size);
    bg.addColorStop(0, "#131a2b");
    bg.addColorStop(0.28, "#1f2a42");
    bg.addColorStop(0.72, "#283550");
    bg.addColorStop(1, "#161e30");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, size, size);

    drawStoneClouds(ctx, size, rand, 30, "#384b70", "#0c111e", 0.15);

    // Upper recessed museum panels (3 architectural bays)
    const pad = 26;
    const gap = 18;
    const panelW = (size - pad * 2 - gap * 2) / 3;
    for (let i = 0; i < 3; i += 1) {
      const px = pad + i * (panelW + gap);
      drawRecessedPanel(
        ctx,
        px,
        54,
        panelW,
        304,
        "rgba(7, 10, 18, 0.65)",
        "rgba(136, 162, 210, 0.24)",
        "rgba(12, 16, 28, 0.22)",
        4,
      );
      ctx.strokeStyle = "rgba(196, 166, 94, 0.17)";
      ctx.lineWidth = 1.2;
      ctx.strokeRect(px + 13, 67, panelW - 26, 278);
    }

    // Dado rail
    ctx.fillStyle = "#151d2f";
    ctx.fillRect(0, 372, size, 12);
    ctx.fillStyle = "rgba(196, 174, 122, 0.26)";
    ctx.fillRect(0, 371, size, 2.5);
    ctx.fillStyle = "rgba(0, 0, 0, 0.52)";
    ctx.fillRect(0, 384, size, 4);

    // Lower wainscoting
    for (let i = 0; i < 3; i += 1) {
      const px = pad + i * (panelW + gap);
      drawRecessedPanel(
        ctx,
        px,
        398,
        panelW,
        82,
        "rgba(6, 9, 16, 0.68)",
        "rgba(126, 152, 200, 0.22)",
        "rgba(11, 15, 26, 0.34)",
        3,
      );
    }

    // Warm gallery spotlight pools
    for (const cx of [size * 0.22, size * 0.5, size * 0.78]) {
      const cone = ctx.createRadialGradient(cx, 54, 6, cx, 190, 200);
      cone.addColorStop(0, "rgba(255, 234, 196, 0.3)");
      cone.addColorStop(0.45, "rgba(232, 214, 182, 0.11)");
      cone.addColorStop(1, "rgba(210, 198, 175, 0)");
      ctx.fillStyle = cone;
      ctx.fillRect(0, 0, size, size);
    }
  } else {
    // 2026: Near-black charcoal (#15161a) with subtle modern architectural panelling
    const bg = ctx.createLinearGradient(0, 0, 0, size);
    bg.addColorStop(0, "#0d0e12");
    bg.addColorStop(0.3, "#15171c");
    bg.addColorStop(0.75, "#1b1d24");
    bg.addColorStop(1, "#101116");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, size, size);

    drawStoneClouds(ctx, size, rand, 28, "#282b34", "#08090c", 0.14);

    // Modern architectural vertical slate panels with crisp reveal channels
    const cols = 4;
    const panelW = size / cols;
    for (let i = 0; i < cols; i += 1) {
      const px = i * panelW;
      // Subtle vertical reveal shadow groove
      ctx.fillStyle = "rgba(4, 5, 8, 0.85)";
      ctx.fillRect(px, 0, 4, size);
      // Soft satin rim along panel edge
      ctx.fillStyle = "rgba(150, 162, 186, 0.12)";
      ctx.fillRect(px + 4, 0, 2, size);

      // Large subtle recessed bay
      drawRecessedPanel(
        ctx,
        px + 12,
        46,
        panelW - 22,
        342,
        "rgba(4, 5, 8, 0.55)",
        "rgba(136, 146, 168, 0.13)",
        "rgba(10, 11, 15, 0.18)",
        2,
      );
    }

    // Minimalist horizontal datum reveal line
    ctx.fillStyle = "rgba(5, 6, 9, 0.78)";
    ctx.fillRect(0, 396, size, 4);
    ctx.fillStyle = "rgba(176, 148, 102, 0.18)";
    ctx.fillRect(0, 400, size, 1.5);

    // Warm-neutral gallery spotlight pools washing down the charcoal panels
    for (const cx of [size * 0.22, size * 0.5, size * 0.78]) {
      const cone = ctx.createRadialGradient(cx, 54, 6, cx, 190, 200);
      cone.addColorStop(0, "rgba(255, 240, 214, 0.26)");
      cone.addColorStop(0.45, "rgba(225, 226, 238, 0.1)");
      cone.addColorStop(1, "rgba(200, 210, 230, 0)");
      ctx.fillStyle = cone;
      ctx.fillRect(0, 0, size, size);
    }
  }

  // Top crown-entablature drop shadow + bottom baseboard contact AO gradient baked into wall
  const topShadow = ctx.createLinearGradient(0, 0, 0, 74);
  topShadow.addColorStop(0, "rgba(0, 0, 0, 0.65)");
  topShadow.addColorStop(0.55, "rgba(0, 0, 0, 0.24)");
  topShadow.addColorStop(1, "rgba(0, 0, 0, 0)");
  ctx.fillStyle = topShadow;
  ctx.fillRect(0, 0, size, 74);

  const botShadow = ctx.createLinearGradient(0, size - 44, 0, size);
  botShadow.addColorStop(0, "rgba(0, 0, 0, 0)");
  botShadow.addColorStop(1, "rgba(0, 0, 0, 0.58)");
  ctx.fillStyle = botShadow;
  ctx.fillRect(0, size - 44, size, 44);

  return finalizeTexture(canvas, true);
}

/**
 * Procedural polished stone / marble floor albedo texture:
 * - 2024: dark marble with subtle organic veining & metallic gold inlay lines
 * - 2026: dark polished grey architectural stone with tile seams
 * - 2025: warm beige / taupe polished stone / travertine (not stark white)
 */
export function createFloorTexture(style: Style): CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const size = 512;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  const rand = mulberry32(style === "grand" ? 20242 : style === "classic" ? 20252 : 20262);

  if (style === "grand") {
    // 2024: Dark obsidian-espresso marble with gold inlay border & geometric framing
    const bg = ctx.createRadialGradient(size * 0.5, size * 0.5, 20, size * 0.5, size * 0.5, size * 0.72);
    bg.addColorStop(0, "#2b221e");
    bg.addColorStop(0.6, "#1b1615");
    bg.addColorStop(1, "#120f0e");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, size, size);

    drawStoneClouds(ctx, size, rand, 46, "#3a2e28", "#0c0908", 0.24);
    drawMarbleVeins(ctx, size, rand, 18, "#6f5c4e", 0.9, 2.6, 0.3);
    drawMarbleVeins(ctx, size, rand, 12, "#c8a358", 0.6, 1.5, 0.26);

    // Subtle dark marble slab seams (2x2)
    ctx.strokeStyle = "rgba(8, 6, 5, 0.75)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(size / 2, 0);
    ctx.lineTo(size / 2, size);
    ctx.moveTo(0, size / 2);
    ctx.lineTo(size, size / 2);
    ctx.stroke();

    // Rich gold inlay perimeter frame & inner border
    ctx.strokeStyle = "#caa34a";
    ctx.lineWidth = 4;
    ctx.strokeRect(32, 32, size - 64, size - 64);

    ctx.strokeStyle = "rgba(214, 174, 82, 0.55)";
    ctx.lineWidth = 1.8;
    ctx.strokeRect(46, 46, size - 92, size - 92);

    // Subtle gold inlay diamond around center pedestal
    ctx.save();
    ctx.translate(size / 2, size / 2);
    ctx.rotate(Math.PI / 4);
    ctx.strokeStyle = "rgba(214, 174, 82, 0.65)";
    ctx.lineWidth = 2.6;
    ctx.strokeRect(-74, -74, 148, 148);
    ctx.restore();

    // Soft warm sheen pool under overhead light
    const sheen = ctx.createRadialGradient(size * 0.5, size * 0.48, 10, size * 0.5, size * 0.48, 185);
    sheen.addColorStop(0, "rgba(255, 224, 160, 0.22)");
    sheen.addColorStop(0.55, "rgba(212, 172, 110, 0.08)");
    sheen.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = sheen;
    ctx.fillRect(0, 0, size, size);
  } else if (style === "classic") {
    // 2025: Warm beige / taupe polished stone tiles (never stark white)
    const bg = ctx.createRadialGradient(size * 0.5, size * 0.5, 20, size * 0.5, size * 0.5, size * 0.72);
    bg.addColorStop(0, "#bfb09a");
    bg.addColorStop(0.65, "#aa9a84");
    bg.addColorStop(1, "#8f7f6b");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, size, size);

    drawStoneClouds(ctx, size, rand, 52, "#d8cbb6", "#7a6b59", 0.22);
    drawMarbleVeins(ctx, size, rand, 20, "#d8ccb8", 1.0, 3.0, 0.34);
    drawMarbleVeins(ctx, size, rand, 16, "#786957", 0.7, 1.8, 0.26);

    // 3x3 polished travertine tile seams
    const tiles = 3;
    const step = size / tiles;
    for (let i = 1; i < tiles; i += 1) {
      const p = i * step;
      ctx.fillStyle = "rgba(74, 62, 48, 0.48)";
      ctx.fillRect(p - 1.5, 0, 3, size);
      ctx.fillRect(0, p - 1.5, size, 3);
      ctx.fillStyle = "rgba(244, 234, 218, 0.28)";
      ctx.fillRect(p + 1.5, 0, 1.5, size);
      ctx.fillRect(0, p + 1.5, size, 1.5);
    }

    // Subtle taupe stone border band
    ctx.strokeStyle = "rgba(92, 78, 62, 0.46)";
    ctx.lineWidth = 4;
    ctx.strokeRect(26, 26, size - 52, size - 52);

    // Soft warm pool under gallery light
    const sheen = ctx.createRadialGradient(size * 0.5, size * 0.48, 12, size * 0.5, size * 0.48, 190);
    sheen.addColorStop(0, "rgba(255, 244, 224, 0.26)");
    sheen.addColorStop(0.55, "rgba(255, 236, 208, 0.09)");
    sheen.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = sheen;
    ctx.fillRect(0, 0, size, size);
  } else {
    // 2026: Dark polished grey stone with crisp architectural tile seams
    const bg = ctx.createRadialGradient(size * 0.5, size * 0.5, 20, size * 0.5, size * 0.5, size * 0.72);
    bg.addColorStop(0, "#464b58");
    bg.addColorStop(0.6, "#323642");
    bg.addColorStop(1, "#232630");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, size, size);

    drawStoneClouds(ctx, size, rand, 50, "#5c6375", "#191c24", 0.24);
    drawMarbleVeins(ctx, size, rand, 16, "#687185", 0.8, 2.2, 0.26);
    drawMarbleVeins(ctx, size, rand, 12, "#191c22", 0.7, 1.8, 0.3);

    // 3x3 large format polished slate tile grid with crisp bevelled seams
    const tiles = 3;
    const step = size / tiles;
    for (let i = 1; i < tiles; i += 1) {
      const p = i * step;
      ctx.fillStyle = "rgba(10, 12, 16, 0.82)";
      ctx.fillRect(p - 2, 0, 3.8, size);
      ctx.fillRect(0, p - 2, size, 3.8);
      ctx.fillStyle = "rgba(170, 182, 206, 0.22)";
      ctx.fillRect(p + 1.8, 0, 1.6, size);
      ctx.fillRect(0, p + 1.8, size, 1.6);
    }

    // Fine perimeter stone inlay seam
    ctx.strokeStyle = "rgba(165, 178, 202, 0.24)";
    ctx.lineWidth = 2;
    ctx.strokeRect(24, 24, size - 48, size - 48);

    // Soft cool-warm gallery specular sheen pool
    const sheen = ctx.createRadialGradient(size * 0.5, size * 0.48, 12, size * 0.5, size * 0.48, 195);
    sheen.addColorStop(0, "rgba(232, 240, 255, 0.26)");
    sheen.addColorStop(0.55, "rgba(186, 202, 230, 0.1)");
    sheen.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = sheen;
    ctx.fillRect(0, 0, size, size);
  }

  return finalizeTexture(canvas, true);
}

/**
 * Matching roughness map: high-polish low-roughness stone slabs (~0.10–0.14) with
 * rougher matte grout seams (~0.76) so specular reflections break crisply across tiles.
 */
export function createFloorRoughnessTexture(style: Style): CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  const rand = mulberry32(style === "grand" ? 20243 : style === "classic" ? 20253 : 20263);
  // Low roughness (~0.10–0.14) for lacquered/polished museum marble & stone
  ctx.fillStyle = style === "grand" ? "rgb(26,26,26)" : style === "modern" ? "rgb(30,30,30)" : "rgb(40,40,40)";
  ctx.fillRect(0, 0, size, size);

  drawStoneClouds(ctx, size, rand, 32, "rgb(58,58,58)", "rgb(16,16,16)", 0.34);

  const tiles = style === "grand" ? 2 : 3;
  const step = size / tiles;
  ctx.fillStyle = "rgb(196,196,196)";
  for (let i = 1; i < tiles; i += 1) {
    const p = i * step;
    ctx.fillRect(p - 1.5, 0, 3, size);
    ctx.fillRect(0, p - 1.5, size, 3);
  }

  return finalizeTexture(canvas, false);
}

/**
 * Lightweight procedural studio environment map for polished floor clearcoat sheen.
 * Generated once on mount (128×64, zero real-time render passes or extra lights).
 */
export function createGalleryEnvTexture(style: Style): CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const w = 128;
  const h = 64;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  const bg = ctx.createLinearGradient(0, 0, 0, h);
  if (style === "grand") {
    bg.addColorStop(0, "#5e3e26");
    bg.addColorStop(0.32, "#3a161c");
    bg.addColorStop(0.65, "#190c0e");
    bg.addColorStop(1, "#0d0909");
  } else if (style === "classic") {
    bg.addColorStop(0, "#686258");
    bg.addColorStop(0.34, "#2b3752");
    bg.addColorStop(0.68, "#182030");
    bg.addColorStop(1, "#121316");
  } else {
    bg.addColorStop(0, "#5d687d");
    bg.addColorStop(0.32, "#242a36");
    bg.addColorStop(0.65, "#12151c");
    bg.addColorStop(1, "#0b0d12");
  }
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Soft gallery ceiling track-light strips reflected across the stone clearcoat
  const stripColor =
    style === "grand"
      ? "rgba(255, 220, 152, 0.85)"
      : style === "classic"
        ? "rgba(255, 238, 206, 0.78)"
        : "rgba(226, 238, 255, 0.88)";
  for (const [cx, cy, rx, ry] of [
    [w * 0.25, h * 0.22, 22, 6],
    [w * 0.58, h * 0.18, 26, 7],
    [w * 0.82, h * 0.26, 18, 5],
  ] as const) {
    const g = ctx.createRadialGradient(cx, cy, 1, cx, cy, rx);
    g.addColorStop(0, stripColor);
    g.addColorStop(0.45, stripColor.replace(/0\.\d+\)$/, "0.32)"));
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(1, ry / rx);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  const tex = new CanvasTexture(canvas);
  tex.colorSpace = SRGBColorSpace;
  tex.mapping = EquirectangularReflectionMapping;
  tex.minFilter = LinearFilter;
  tex.magFilter = LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Soft, faded, low-opacity fake floor reflection map strictly confined inside the 3.2×3.2 room.
 * Uses the exact (+1,+1,+1) isometric mirror projection: a point (x, h, z) reflects onto y=0 at (x+h, z+h).
 * Captures mirrored wall bottoms, arch/painting glows, and key vertical prop silhouettes.
 */
export function createFloorReflectionTexture(style: Style): CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  const toPx = (v: number) => ((v + 1.6) / 3.2) * size;

  /** Draw a soft mirrored streak from a prop base (x,z) along (+1,+1) iso reflection axis. */
  const drawPropStreak = (
    x: number,
    z: number,
    lenWorld: number,
    widthPx: number,
    colorRgb: string,
    peakAlpha: number,
  ) => {
    const x0 = toPx(x);
    const y0 = toPx(z);
    const d = (lenWorld / 3.2) * size;
    const x1 = x0 + d;
    const y1 = y0 + d;
    const grad = ctx.createLinearGradient(x0, y0, x1, y1);
    grad.addColorStop(0, `rgba(${colorRgb}, ${peakAlpha})`);
    grad.addColorStop(0.35, `rgba(${colorRgb}, ${(peakAlpha * 0.62).toFixed(3)})`);
    grad.addColorStop(0.75, `rgba(${colorRgb}, ${(peakAlpha * 0.2).toFixed(3)})`);
    grad.addColorStop(1, `rgba(${colorRgb}, 0)`);
    ctx.save();
    ctx.strokeStyle = grad;
    ctx.lineWidth = widthPx;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.stroke();
    ctx.restore();
  };

  /** Soft mirrored wall-bottom tint & trim bounce fading inward from back (-Z) and left (-X) walls. */
  const drawWallReflections = (
    wallRgb: string,
    trimRgb: string,
    washRgb: string,
    wallAlpha: number,
    trimAlpha: number,
  ) => {
    const depth = size * 0.34;
    // Back wall (-Z, top edge y=0)
    const topGrad = ctx.createLinearGradient(0, 0, 0, depth);
    topGrad.addColorStop(0, `rgba(${trimRgb}, ${trimAlpha})`);
    topGrad.addColorStop(0.14, `rgba(${wallRgb}, ${wallAlpha})`);
    topGrad.addColorStop(0.55, `rgba(${wallRgb}, ${(wallAlpha * 0.35).toFixed(3)})`);
    topGrad.addColorStop(1, `rgba(${wallRgb}, 0)`);
    ctx.fillStyle = topGrad;
    ctx.fillRect(0, 0, size, depth);

    // Left wall (-X, left edge x=0)
    const leftGrad = ctx.createLinearGradient(0, 0, depth, 0);
    leftGrad.addColorStop(0, `rgba(${trimRgb}, ${trimAlpha})`);
    leftGrad.addColorStop(0.14, `rgba(${wallRgb}, ${wallAlpha})`);
    leftGrad.addColorStop(0.55, `rgba(${wallRgb}, ${(wallAlpha * 0.35).toFixed(3)})`);
    leftGrad.addColorStop(1, `rgba(${wallRgb}, 0)`);
    ctx.fillStyle = leftGrad;
    ctx.fillRect(0, 0, depth, size);

    // Reflected overhead gallery track-light wall washes pooling softly near both walls
    for (const frac of [0.24, 0.52, 0.78]) {
      const rgTop = ctx.createRadialGradient(size * frac, 18, 2, size * frac, 38, 44);
      rgTop.addColorStop(0, `rgba(${washRgb}, 0.28)`);
      rgTop.addColorStop(0.5, `rgba(${washRgb}, 0.1)`);
      rgTop.addColorStop(1, `rgba(${washRgb}, 0)`);
      ctx.fillStyle = rgTop;
      ctx.fillRect(0, 0, size, size * 0.45);

      const rgLeft = ctx.createRadialGradient(18, size * frac, 2, 38, size * frac, 44);
      rgLeft.addColorStop(0, `rgba(${washRgb}, 0.26)`);
      rgLeft.addColorStop(0.5, `rgba(${washRgb}, 0.09)`);
      rgLeft.addColorStop(1, `rgba(${washRgb}, 0)`);
      ctx.fillStyle = rgLeft;
      ctx.fillRect(0, 0, size * 0.45, size);
    }
  };

  if (style === "grand") {
    // 2024: Burgundy wall-bottom & gilded trim reflection + gold arch + trophy + winged marble statue
    drawWallReflections("105, 24, 38", "226, 182, 82", "255, 218, 146", 0.36, 0.34);
    // Mirrored gold arch reflection on back-center marble
    drawPropStreak(0, -1.42, 0.92, 34, "232, 186, 86", 0.36);
    // Center trophy & marble pedestal mirrored golden-ivory glow
    drawPropStreak(0.04, -0.1, 0.96, 30, "238, 198, 114", 0.38);
    // Winged ivory marble statue mirrored reflection streak
    drawPropStreak(1.2, 0.38, 0.72, 24, "238, 228, 210", 0.34);
    // Subtle dark burgundy bench sheen
    drawPropStreak(0, 1.14, 0.34, 42, "120, 46, 58", 0.2);
  } else if (style === "classic") {
    // 2025: Slate navy wall-bottom & warm bronze/cream reflection + marble bust + banners
    drawWallReflections("42, 58, 92", "212, 182, 122", "255, 236, 198", 0.26, 0.24);
    // Mirrored center wall banners glow
    drawPropStreak(0, -1.45, 0.65, 22, "228, 206, 158", 0.24);
    drawPropStreak(-1.45, 0, 0.65, 22, "228, 206, 158", 0.24);
    // Center classical marble bust mirrored ivory reflection on travertine
    drawPropStreak(0.04, -0.1, 0.88, 28, "250, 242, 226", 0.34);
    // Subtle bench reflection
    drawPropStreak(0, 1.14, 0.32, 40, "52, 62, 82", 0.16);
  } else {
    // 2026: Charcoal wall-bottom & cool silver cove-light reflection + orb + glass cases + twisted sculpture
    drawWallReflections("44, 50, 66", "194, 210, 236", "224, 236, 255", 0.34, 0.32);
    // Center luminous orb reflection streak across polished grey stone
    drawPropStreak(0.04, -0.14, 1.05, 36, "232, 242, 255", 0.44);
    // Both illuminated glass vitrines reflecting softly onto the floor
    drawPropStreak(0.88, 0.04, 0.72, 28, "216, 230, 250", 0.32);
    drawPropStreak(-0.88, -0.06, 0.72, 28, "216, 230, 250", 0.32);
    // Twisted alabaster-silver pedestal sculpture mirrored reflection
    drawPropStreak(1.08, 1.04, 0.56, 22, "228, 236, 248", 0.34);
    // Subtle bench reflection
    drawPropStreak(0, 1.14, 0.3, 40, "74, 84, 104", 0.18);
  }

  // Diagonal architectural specular glaze sweep (soft Fresnel-like polished stone sheen)
  const glaze = ctx.createLinearGradient(0, size * 0.12, size, size * 0.88);
  const glazeRgb =
    style === "grand"
      ? "255, 224, 168"
      : style === "classic"
        ? "255, 244, 226"
        : "220, 234, 255";
  glaze.addColorStop(0, `rgba(${glazeRgb}, 0)`);
  glaze.addColorStop(0.38, `rgba(${glazeRgb}, 0.13)`);
  glaze.addColorStop(0.52, `rgba(${glazeRgb}, 0.2)`);
  glaze.addColorStop(0.68, `rgba(${glazeRgb}, 0.06)`);
  glaze.addColorStop(1, `rgba(${glazeRgb}, 0)`);
  ctx.fillStyle = glaze;
  ctx.fillRect(0, 0, size, size);

  // Softly fade out the outer 6px margin so reflections stay strictly inside the cube outline
  ctx.globalCompositeOperation = "destination-in";
  const mask = ctx.createLinearGradient(0, 0, size, 0);
  mask.addColorStop(0, "rgba(0,0,0,0.85)");
  mask.addColorStop(0.04, "rgba(0,0,0,1)");
  mask.addColorStop(0.96, "rgba(0,0,0,1)");
  mask.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = mask;
  ctx.fillRect(0, 0, size, size);
  const maskY = ctx.createLinearGradient(0, 0, 0, size);
  maskY.addColorStop(0, "rgba(0,0,0,0.85)");
  maskY.addColorStop(0.04, "rgba(0,0,0,1)");
  maskY.addColorStop(0.96, "rgba(0,0,0,1)");
  maskY.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = maskY;
  ctx.fillRect(0, 0, size, size);
  ctx.globalCompositeOperation = "source-over";

  return finalizeTexture(canvas, true);
}

/**
 * Linear alpha contact-shadow texture for floor-to-wall AO strips and wall corner crease.
 * Dark at v=0 (wall base), fading cleanly to transparent at v=1.
 */
export function createContactAoTexture(): CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = 16;
  canvas.height = 128;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  const grad = ctx.createLinearGradient(0, 0, 0, 128);
  grad.addColorStop(0, "rgba(0,0,0,0.72)");
  grad.addColorStop(0.32, "rgba(0,0,0,0.34)");
  grad.addColorStop(0.7, "rgba(0,0,0,0.09)");
  grad.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 16, 128);
  return finalizeTexture(canvas, false);
}

/** Soft radial contact shadow placed under pedestals, benches, plants, and glass cases. */
export function createPropShadowTexture(): CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  const grad = ctx.createRadialGradient(64, 64, 6, 64, 64, 62);
  grad.addColorStop(0, "rgba(0,0,0,0.62)");
  grad.addColorStop(0.45, "rgba(0,0,0,0.3)");
  grad.addColorStop(0.8, "rgba(0,0,0,0.07)");
  grad.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  return finalizeTexture(canvas, false);
}
