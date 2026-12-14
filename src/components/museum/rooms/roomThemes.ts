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
    walls: "#6b1520",
    floor: "#141418",
    trim: "#c9a227",
    accent: "#e8c547",
    glow: "#f0c14a",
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
    walls: "#121214",
    floor: "#9a9aa0",
    trim: "#8a6a3a",
    accent: "#c4a574",
    glow: "#e8eef5",
    light: "#f4f7fb",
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
    walls: "#1a2a4a",
    floor: "#e8dcc8",
    trim: "#c9a227",
    accent: "#d4b45a",
    glow: "#3a5080",
    light: "#b8c8e8",
    bench: "#1a1a22",
    plantPot: "#2a2430",
    plantFoliage: "#356040",
    rope: "black",
    style: "classic",
  },
};

/** Desktop layout percentages from Figma frame 23:4 (1920×1080). */
export const ROOM_LAYOUT: Record<RoomTheme["slot"], { left: string; top: string; width: string; height: string }> = {
  topLeft: { left: "24.7%", top: "9.7%", width: "27.8%", height: "42.7%" },
  topRight: { left: "47.7%", top: "9.1%", width: "27.6%", height: "42.3%" },
  bottom: { left: "36.8%", top: "41.1%", width: "28.4%", height: "43.7%" },
};

export const ROOM_ORDER: MuseumYear[] = [2024, 2026, 2025];

export const ACCENT_LIME = "#d1e933";
