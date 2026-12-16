/**
 * Experiment-only painting “pop” variants for Umad mockups.
 * Driven by `?pop=current|a|b|c` on the year-room URL — not for PR #90.
 */

export type PaintPopId = "current" | "a" | "b" | "c";

export type PaintPopConfig = {
  id: PaintPopId;
  label: string;
  /** Soft glow plane on the wall behind each frame. */
  wallHalo: boolean;
  haloScale: number;
  haloOpacity: number;
  /** Multiplier on meshBasicMaterial RGB (>1 brightens dark posters). */
  artworkBright: number;
  matColor: string;
  matWidth: number;
  /** Extra gap between frames (world units). */
  gapBoost: number;
  lightPoolOpacity: number;
  lightHotOpacity: number;
  frameRoughness: number;
  frameMetalness: number;
  /** Always-on subtle frame emissive (not only hover). */
  frameIdleEmissive: number;
};

export const PAINT_POP_VARIANTS: Record<PaintPopId, PaintPopConfig> = {
  current: {
    id: "current",
    label: "Current",
    wallHalo: false,
    haloScale: 1.15,
    haloOpacity: 0,
    artworkBright: 1,
    matColor: "#f7f0e4",
    matWidth: 0.09,
    gapBoost: 0,
    lightPoolOpacity: 0.24,
    lightHotOpacity: 0.14,
    frameRoughness: 0.24,
    frameMetalness: 0.9,
    frameIdleEmissive: 0,
  },
  /** A — Gallery spotlights: wall halo + stronger picture lights + shinier frames. */
  a: {
    id: "a",
    label: "A · Halo + lights",
    wallHalo: true,
    haloScale: 1.38,
    haloOpacity: 0.38,
    artworkBright: 1.08,
    matColor: "#f7f0e4",
    matWidth: 0.09,
    gapBoost: 0,
    lightPoolOpacity: 0.44,
    lightHotOpacity: 0.3,
    frameRoughness: 0.1,
    frameMetalness: 0.96,
    frameIdleEmissive: 0.22,
  },
  /** B — Bright canvases: clearer artwork, lighter mats, more even spacing. */
  b: {
    id: "b",
    label: "B · Bright + mats",
    wallHalo: false,
    haloScale: 1.15,
    haloOpacity: 0,
    artworkBright: 1.42,
    matColor: "#fffaf3",
    matWidth: 0.14,
    gapBoost: 0.1,
    lightPoolOpacity: 0.28,
    lightHotOpacity: 0.16,
    frameRoughness: 0.2,
    frameMetalness: 0.9,
    frameIdleEmissive: 0.05,
  },
  /** C — Full pop: halo + bright artwork + light mats + lights (combined). */
  c: {
    id: "c",
    label: "C · Full pop",
    wallHalo: true,
    haloScale: 1.32,
    haloOpacity: 0.3,
    artworkBright: 1.28,
    matColor: "#fff8ee",
    matWidth: 0.12,
    gapBoost: 0.08,
    lightPoolOpacity: 0.4,
    lightHotOpacity: 0.26,
    frameRoughness: 0.11,
    frameMetalness: 0.95,
    frameIdleEmissive: 0.18,
  },
};

export function parsePaintPop(value: string | null | undefined): PaintPopId {
  if (value === "a" || value === "b" || value === "c" || value === "current") return value;
  return "current";
}
