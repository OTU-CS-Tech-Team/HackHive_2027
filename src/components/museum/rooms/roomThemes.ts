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

/** Year → look mapping follows Figma frame names (ordered newest to oldest). */
export const ROOM_THEMES: Record<MuseumYear, RoomTheme> = {
  2024: {
    year: 2024,
    label: "HackHive 2024 — Grand Hall",
    slot: "bottom",
    walls: "#421118",
    floor: "#1c1716",
    trim: "#c69e35",
    accent: "#dfba4f",
    glow: "#e6be58",
    light: "#ffd896",
    bench: "#581b28",
    plantPot: "#382819",
    plantFoliage: "#2d5f37",
    rope: "brass-red",
    style: "grand",
  },
  2026: {
    year: 2026,
    label: "HackHive 2026 — Modern Gallery",
    slot: "topLeft",
    walls: "#15161a",
    floor: "#30343e",
    trim: "#9c7a48",
    accent: "#cca972",
    glow: "#dce6f7",
    light: "#f6ead4",
    bench: "#20232c",
    plantPot: "#2b2d35",
    plantFoliage: "#355d42",
    rope: "none",
    style: "modern",
  },
  2025: {
    year: 2025,
    label: "HackHive 2025 — Classic Museum",
    slot: "topRight",
    walls: "#1f2738",
    floor: "#afa08a",
    trim: "#c49e3a",
    accent: "#d8b658",
    glow: "#7c96cc",
    light: "#ffe4bc",
    bench: "#1c2231",
    plantPot: "#2c2633",
    plantFoliage: "#30583c",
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

/** Newest-to-oldest order: top-left (2026), top-right (2025), bottom (2024). */
export const ROOM_ORDER: MuseumYear[] = [2026, 2025, 2024];

/**
 * Honeycomb of equal-size isometric cutaway cubes (Figma 23:4).
 * Keep `ROOM_CUBE` in sync with `MuseumRoom` / `ROOM_SIZE`.
 *
 * Screen projection with an orthographic camera along (+x,+y,+z):
 *   sx ∝ x − z,  sy ∝ y√2 − (x+z).
 * Each room’s silhouette is a pointy-top hex of width `2·ROOM_CUBE` and
 * height `ROOM_CUBE·(2+√2)`.
 *
 * Grid pitch equals the room size so silhouettes **touch** (zero gap, zero
 * interior overlap) — a tight honeycomb:
 *   - Row 1: 2026 left, 2025 right — shared vertical edge (Δsx = hex width).
 *   - Row 2: 2024 centred under that edge (Δsx = hex width / 2).
 *   - Row pitch = `P·(1+√2)` (iso-cube face-adjacent step; analogue of
 *     regular-hex `0.75 × hex height`).
 *
 * All three share one view-depth (`x+y+z`), so no room is in front of another.
 */
export const ROOM_CUBE = 3.2;
/** Honeycomb cell pitch — equals `ROOM_CUBE` for flush shared edges. */
export const ROOM_HEX_PITCH = ROOM_CUBE;
const P = ROOM_HEX_PITCH;

export const ROOM_WORLD: Record<MuseumYear, { position: [number, number, number]; scale: number }> = {
  /** Top-left — right vertical edge is the shared seam. */
  2026: { position: [-P / 2, 0, P / 2], scale: 1 },
  /** Top-right — left vertical edge is the same shared seam. */
  2025: { position: [P / 2, 0, -P / 2], scale: 1 },
  /**
   * Bottom — SE neighbour in xz, sunk by P for equal view-depth.
   * Upper slanted edges sit flush on 2026’s lower-right and 2025’s lower-left.
   */
  2024: { position: [P / 2, -P, P / 2], scale: 1 },
};
