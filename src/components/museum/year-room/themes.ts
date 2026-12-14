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
    background: "radial-gradient(ellipse at 50% 35%, #2a2428 0%, #121014 48%, #050505 100%)",
    wall: "#5c1a24",
    wallAccent: "#3d1018",
    floor: "#1a1614",
    floorVein: "#c9a227",
    frame: "#d4af37",
    metal: "#c9a45c",
    rope: "#8b1e2d",
    fabric: "#4a1520",
    trim: "#b8860b",
    emissive: "#ffcc80",
    projectBg: "#0c0c0e",
    nameBox: "#c8c8c8",
    detailBox: "#2a2a2e",
    frameStyle: "ornate-portrait",
    lightStyle: "warm-points",
  },
  2025: {
    year: 2025,
    label: "2025 HackHive",
    background: "radial-gradient(ellipse at 50% 35%, #1e2433 0%, #10131c 48%, #050508 100%)",
    wall: "#1a2744",
    wallAccent: "#121b30",
    floor: "#d9c9a8",
    floorVein: "#c4b08a",
    frame: "#c9a227",
    metal: "#b8953a",
    rope: "#1a1a1a",
    fabric: "#152038",
    trim: "#d4af37",
    emissive: "#ffe0a3",
    projectBg: "#0b0f18",
    nameBox: "#9aa6b8",
    detailBox: "#152038",
    frameStyle: "ornate-landscape",
    lightStyle: "spot-tracks",
  },
  2026: {
    year: 2026,
    label: "2026 HackHive",
    background: "radial-gradient(ellipse at 50% 35%, #1c1c1c 0%, #0c0c0c 48%, #000 100%)",
    wall: "#141414",
    wallAccent: "#0a0a0a",
    floor: "#2b2b2b",
    floorVein: "#3a3a3a",
    frame: "#a67c52",
    metal: "#8a6844",
    rope: "#333333",
    fabric: "#1a1a1a",
    trim: "#a67c52",
    emissive: "#ffcc80",
    projectBg: "#000000",
    nameBox: "#cfcfcf",
    detailBox: "#2e2e2e",
    frameStyle: "thin-bronze",
    lightStyle: "glow-strips",
  },
};

export const ROOM_SIZE = 8;
export const WALL_HEIGHT = 4.2;
