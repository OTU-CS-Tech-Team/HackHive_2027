export type ArchiveYear = 2024 | 2025 | 2026;

export type YearTheme = {
  year: ArchiveYear;
  label: string;
  background: string;
  wall: string;
  wallAccent: string;
  floor: string;
  floorVein: string;
  frame: string;
  metal: string;
  rope: string;
  fabric: string;
  trim: string;
  emissive: string;
  projectBg: string;
  nameBox: string;
  detailBox: string;
  frameStyle: "ornate-portrait" | "ornate-landscape" | "thin-bronze";
  lightStyle: "warm-points" | "spot-tracks" | "glow-strips";
  ambient: number;
  sun: number;
};

export const ARCHIVE_ROUTE_YEARS = [2024, 2025, 2026] as const;

export function isArchiveYear(value: string | number): value is ArchiveYear {
  const year = typeof value === "string" ? Number(value) : value;
  return year === 2024 || year === 2025 || year === 2026;
}

export const YEAR_THEMES: Record<ArchiveYear, YearTheme> = {
  2024: {
    year: 2024,
    label: "2024 HackHive",
    background: "radial-gradient(ellipse at 50% 42%, #3a3034 0%, #161218 52%, #050505 100%)",
    wall: "#7a2c38",
    wallAccent: "#541e28",
    floor: "#1c1612",
    floorVein: "#e0c060",
    frame: "#d4af37",
    metal: "#c9a45c",
    rope: "#8b1e2d",
    fabric: "#5a1c28",
    trim: "#c9a227",
    emissive: "#ffd7a0",
    projectBg: "#0c0c0e",
    nameBox: "#c8c8c8",
    detailBox: "#2a2a2e",
    frameStyle: "ornate-portrait",
    lightStyle: "warm-points",
    ambient: 1.28,
    sun: 1.85,
  },
  2025: {
    year: 2025,
    label: "2025 HackHive",
    background: "radial-gradient(ellipse at 50% 42%, #3a4864 0%, #1a2232 52%, #080b12 100%)",
    wall: "#2a4068",
    wallAccent: "#1e3454",
    floor: "#efe0c4",
    floorVein: "#d8c6a0",
    frame: "#c9a227",
    metal: "#b8953a",
    rope: "#1a1a1a",
    fabric: "#1a2a4a",
    trim: "#d4af37",
    emissive: "#ffe0a3",
    projectBg: "#0b0f18",
    nameBox: "#9aa6b8",
    detailBox: "#152038",
    frameStyle: "ornate-landscape",
    lightStyle: "spot-tracks",
    ambient: 1.18,
    sun: 1.7,
  },
  2026: {
    year: 2026,
    label: "2026 HackHive",
    background: "radial-gradient(ellipse at 50% 42%, #2a2a30 0%, #121216 52%, #050508 100%)",
    wall: "#16161a",
    wallAccent: "#0e0e12",
    floor: "#0a0a0e",
    floorVein: "#a8c8e8",
    frame: "#a89068",
    metal: "#8a7860",
    rope: "#222226",
    fabric: "#101014",
    trim: "#c8b090",
    emissive: "#e8f2ff",
    projectBg: "#000000",
    nameBox: "#cfcfcf",
    detailBox: "#1c1c22",
    frameStyle: "thin-bronze",
    lightStyle: "glow-strips",
    // Moodier than 2024/2025 so emissive strips and the armillary read as the light.
    ambient: 0.78,
    sun: 1.05,
  },
};

/**
 * Edge length of the isometric cube room.
 * Sized so 5 portrait paintings (2026) still fit at hero height without packing down.
 */
export const ROOM_SIZE = 10.2;
/**
 * ~1.63× the original 3.8 height. Paired with a mid-wall gallery band so the
 * room stops reading as a wide squat slab with paintings jammed under the crown.
 */
export const WALL_HEIGHT = 6.2;

/** Vertical band used by gallery paintings (above wainscot, with clear headroom). */
export const GALLERY_Y_MIN = 1.45;
export const GALLERY_Y_MAX = WALL_HEIGHT - 0.7;

/**
 * World-space look target — biased toward painting mid-height so hero frames
 * fill more of the viewport than the floor props.
 */
export const ROOM_CENTER: [number, number, number] = [
  ROOM_SIZE / 2,
  (GALLERY_Y_MIN + GALLERY_Y_MAX) / 2,
  ROOM_SIZE / 2,
];
