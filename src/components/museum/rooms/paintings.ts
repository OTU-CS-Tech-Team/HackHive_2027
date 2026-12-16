import type { HackHiveProject } from "@/types/hackhive";
import type { ArchiveCollection } from "@/data/hackhive";
import type { MuseumYear, RoomTheme } from "./roomThemes";

export type RoomPainting = {
  id: string;
  title: string;
  kind: "banner" | "artwork" | "project";
  thumbnail?: string;
  projectId?: string;
  /** Classical works are often landscape; banners stay portrait plaques. */
  aspect?: "portrait" | "landscape";
};

export type PaintingSlot = {
  position: [number, number, number];
  rotation: [number, number, number];
  scale: number;
};

/** Local painting thumbs under /public/museum/paintings (no YouTube hotlinks). */
const LOCAL_PAINTING_THUMBS: Record<string, string> = {
  pantrypal: "/museum/paintings/pantrypal.jpg",
  "nexus-ai": "/museum/paintings/nexus-ai.jpg",
  rotify: "/museum/paintings/rotify.jpg",
  rosetta: "/museum/paintings/rosetta.jpg",
};

/**
 * Public-domain classical works for the three-room selection screen.
 * Sources/licences: public/museum/paintings/classical/SOURCES.md
 */
const CLASSICAL_BY_YEAR: Record<MuseumYear, RoomPainting[]> = {
  2024: [
    {
      id: "liberty",
      title: "Liberty Leading the People",
      kind: "artwork",
      thumbnail: "/museum/paintings/classical/liberty.jpg",
      aspect: "landscape",
    },
    {
      id: "fighting-temeraire",
      title: "The Fighting Temeraire",
      kind: "artwork",
      thumbnail: "/museum/paintings/classical/fighting-temeraire.jpg",
      aspect: "landscape",
    },
  ],
  2025: [
    {
      id: "pearl-earring",
      title: "Girl with a Pearl Earring",
      kind: "artwork",
      thumbnail: "/museum/paintings/classical/pearl-earring.jpg",
      aspect: "portrait",
    },
    {
      id: "rembrandt-self",
      title: "Rembrandt Self-Portrait",
      kind: "artwork",
      thumbnail: "/museum/paintings/classical/rembrandt-self.jpg",
      aspect: "portrait",
    },
  ],
  2026: [
    {
      id: "starry-night",
      title: "The Starry Night",
      kind: "artwork",
      thumbnail: "/museum/paintings/classical/starry-night.jpg",
      aspect: "landscape",
    },
    {
      id: "great-wave",
      title: "The Great Wave off Kanagawa",
      kind: "artwork",
      thumbnail: "/museum/paintings/classical/great-wave.jpg",
      aspect: "landscape",
    },
  ],
};

/**
 * Year banner + a few large classical paintings — selection-screen walls only.
 * Project screenshots stay off this screen (they remain on year/project pages).
 */
export function selectionPaintingsForYear(
  _collections: ArchiveCollection[] | undefined,
  year: MuseumYear,
): RoomPainting[] {
  return [
    { id: `banner-${year}`, title: `${year} HackHive`, kind: "banner", aspect: "portrait" },
    ...CLASSICAL_BY_YEAR[year],
  ];
}

/** Alias kept for the reusable template API. */
export const paintingsForYear = selectionPaintingsForYear;

export function projectPaintingImage(project: HackHiveProject): string | undefined {
  if (project.thumbnail) return project.thumbnail;
  const local = LOCAL_PAINTING_THUMBS[project.id];
  if (local) return local;
  return undefined;
}

/** Lay spaced, readable preview paintings with generous wall breathing room. */
export function paintingLayouts(theme: RoomTheme, count: number): PaintingSlot[] {
  if (count <= 0) return [];
  // Slot 0 = year banner (smaller plaque); later slots = large classical canvases.
  if (theme.style === "grand") {
    const slots: PaintingSlot[] = [
      { position: [-1.54, 1.72, 1.05], rotation: [0, Math.PI / 2, 0], scale: 0.62 },
      { position: [-1.54, 1.52, -0.55], rotation: [0, Math.PI / 2, 0], scale: 1.18 },
      { position: [0.15, 1.52, -1.54], rotation: [0, 0, 0], scale: 1.12 },
    ];
    return slots.slice(0, count);
  }
  if (theme.style === "classic") {
    const slots: PaintingSlot[] = [
      { position: [1.05, 1.72, -1.54], rotation: [0, 0, 0], scale: 0.58 },
      { position: [-0.85, 1.52, -1.54], rotation: [0, 0, 0], scale: 1.15 },
      // Rembrandt toward the back of the left wall so iso view doesn't stack rope posts under it
      { position: [-1.54, 1.62, -0.55], rotation: [0, Math.PI / 2, 0], scale: 1.08 },
    ];
    return slots.slice(0, count);
  }
  const slots: PaintingSlot[] = [
    { position: [0.95, 1.72, -1.54], rotation: [0, 0, 0], scale: 0.6 },
    { position: [-0.72, 1.52, -1.54], rotation: [0, 0, 0], scale: 1.16 },
    { position: [-1.54, 1.52, 0.2], rotation: [0, Math.PI / 2, 0], scale: 1.14 },
  ];
  return slots.slice(0, count);
}
