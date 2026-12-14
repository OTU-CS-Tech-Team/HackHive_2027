export type MuseumYear = 2024 | 2025 | 2026;

export type RoomTheme = {
  year: MuseumYear;
  label: string;
  /** Figma slot: top-left, top-right, or bottom. */
  slot: "topLeft" | "topRight" | "bottom";
  walls: string;
  floor: string;
  trim: string;
  accent: string;
  glow: string;
  light: string;
  bench: string;
  plantPot: string;
  plantFoliage: string;
  rope: "brass-red" | "black" | "none";
  style: "grand" | "classic" | "modern";
};

/** Year → look mapping follows Figma frame names (reviewed). */
export const ROOM_THEMES: Record<MuseumYear, RoomTheme> = {
  2024: {
    year: 2024,
    label: "HackHive 2024 — Grand Hall",
    slot: "topLeft",
    walls: "#7a1a28",
    floor: "#1c1a18",
    trim: "#c9a227",
    accent: "#e8c547",
    glow: "#e0b84a",
    light: "#ffd78a",
    bench: "#4a1830",
    plantPot: "#3a2a18",
    plantFoliage: "#2f6b3a",
    rope: "brass-red",
    style: "grand",
  },
  2026: {
    year: 2026,
    label: "HackHive 2026 — Modern Gallery",
    slot: "topRight",
    walls: "#16161a",
    floor: "#c8c8ce",
    trim: "#8a6a3a",
    accent: "#c4a574",
    glow: "#f2f6fb",
    light: "#f8fafc",
    bench: "#1a1a1e",
    plantPot: "#2a2a30",
    plantFoliage: "#3d6b4a",
    rope: "none",
    style: "modern",
  },
  2025: {
    year: 2025,
    label: "HackHive 2025 — Classic Museum",
    slot: "bottom",
    walls: "#1e3560",
    floor: "#f0e6d4",
    trim: "#c9a227",
    accent: "#d4b45a",
    glow: "#6a82b8",
    light: "#d4dff0",
    bench: "#1a1a22",
    plantPot: "#2a2430",
    plantFoliage: "#356040",
    rope: "black",
    style: "classic",
  },
};

/**
 * Legacy AABB slots (Figma). Prefer hex silhouettes from `roomHex` /
 * `computeRoomHexPercents` for still + canvas hit testing.
 */
export const ROOM_LAYOUT: Record<RoomTheme["slot"], { left: string; top: string; width: string; height: string }> = {
  topLeft: { left: "4.0%", top: "4.0%", width: "48.0%", height: "52.0%" },
  topRight: { left: "46.0%", top: "4.0%", width: "48.0%", height: "52.0%" },
  bottom: { left: "20.0%", top: "40.0%", width: "56.0%", height: "54.0%" },
};

export const ROOM_ORDER: MuseumYear[] = [2024, 2026, 2025];

/**
 * Honeycomb of equal-size isometric cutaway cubes (Figma 23:4).
 * Keep `ROOM_CUBE` in sync with `MuseumRoom` / `ROOM_SIZE`.
 *
 * Screen projection with an orthographic camera along (+x,+y,+z):
 *   sx ∝ x − z,  sy ∝ y√2 − (x+z).
 * Each room’s silhouette is a pointy-top hex of width `2·ROOM_CUBE` and
 * height `ROOM_CUBE·(2+√2)`.
 *
 * Grid pitch `P` is slightly larger than the room so silhouettes are complete
 * separate hex cells that nearly touch (hairline gap — no depth nesting):
 *   - Row 1: 2024 left, 2026 right — Δsx = hex width of the *cell* grid.
 *   - Row 2: 2025 centred under the shared seam (Δsx = hex width / 2).
 *   - Row pitch = `P·(1+√2)` (iso-cube face-adjacent step; the analogue of
 *     regular-hex `0.75 × hex height`).
 *
 * All three share one view-depth (`x+y+z`), so no room is in front of another.
 * Silhouette masks have zero interior overlap.
 */
export const ROOM_CUBE = 3.2;
/** Honeycomb cell pitch (> ROOM_CUBE) so each cutaway is its own hex cell. */
export const ROOM_HEX_PITCH = ROOM_CUBE / 0.9;
const P = ROOM_HEX_PITCH;

export const ROOM_WORLD: Record<MuseumYear, { position: [number, number, number]; scale: number }> = {
  /** Back-left cell. */
  2024: { position: [-P / 2, 0, P / 2], scale: 1 },
  /** Back-right cell — shares the vertical seam with 2024 on the cell grid. */
  2026: { position: [P / 2, 0, -P / 2], scale: 1 },
  /**
   * Front cell — SE neighbour in xz, sunk by P for equal view-depth.
   * Sits in the V under the shared seam; upper slanted edges face 2024 / 2026.
   */
  2025: { position: [P / 2, -P, P / 2], scale: 1 },
};
