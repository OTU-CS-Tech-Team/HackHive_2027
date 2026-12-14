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
 * Honeycomb hex tiling (Figma 23:4) for equal-size isometric cutaway cubes.
 * Keep `ROOM_CUBE` in sync with `MuseumRoom` / `ROOM_SIZE`.
 * Camera along (+x,+y,+z): screen X ∝ x − z, screen Y ∝ y√2 − (x+z).
 *
 * 2024 / 2026 sit on the back row (same x+z). 2025 nests into the V below in
 * screen space. Its Y is lowered by `ROOM_CUBE` so all three share the same
 * view-depth (x+y+z): silhouette hexes touch at shared edges without overlapping,
 * so cutaway floors/props are not occluded by a nearer room.
 */
export const ROOM_CUBE = 3.2;
const S = ROOM_CUBE;
export const ROOM_WORLD: Record<MuseumYear, { position: [number, number, number]; scale: number }> = {
  2024: { position: [-S / 2, 0, S / 2], scale: 1 },
  2026: { position: [S / 2, 0, -S / 2], scale: 1 },
  /** Same xz hex step as a SE neighbour, sunk by S so depth matches the pair. */
  2025: { position: [S / 2, -S, S / 2], scale: 1 },
};
