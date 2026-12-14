import type { HackHiveProject } from "@/types/hackhive";
import type { ArchiveCollection } from "@/data/hackhive";
import type { MuseumYear, RoomTheme } from "./roomThemes";

export type RoomPainting = {
  id: string;
  title: string;
  kind: "banner" | "project";
  thumbnail?: string;
  projectId?: string;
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

/** Year banner plus up to three projects — selection-screen preview only. */
export function selectionPaintingsForYear(collections: ArchiveCollection[], year: MuseumYear): RoomPainting[] {
  const collection = collections.find((entry) => entry.year === year);
  const projects = collection?.projects ?? [];
  const winners = pickPreviewProjects(projects);
  return [
    { id: `banner-${year}`, title: `${year} HackHive`, kind: "banner" },
    ...winners.map((project) => ({
      id: project.id,
      projectId: project.id,
      title: project.title,
      kind: "project" as const,
      thumbnail: projectPaintingImage(project),
    })),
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

function pickPreviewProjects(projects: HackHiveProject[]): HackHiveProject[] {
  const awarded = projects.filter((project) => Boolean(project.award));
  const pool = awarded.length >= 2 ? awarded : projects;
  return pool.slice(0, 3);
}

/** Lay large, readable preview paintings cleanly across the two visible walls. */
export function paintingLayouts(theme: RoomTheme, count: number): PaintingSlot[] {
  if (count <= 0) return [];
  if (theme.style === "grand") {
    const slots: PaintingSlot[] = [
      { position: [-1.52, 1.66, 0.84], rotation: [0, Math.PI / 2, 0], scale: 0.96 },
      { position: [-1.52, 1.66, -0.64], rotation: [0, Math.PI / 2, 0], scale: 0.92 },
      { position: [-1.02, 1.66, -1.52], rotation: [0, 0, 0], scale: 0.76 },
      { position: [1.02, 1.66, -1.52], rotation: [0, 0, 0], scale: 0.76 },
    ];
    return slots.slice(0, count);
  }
  if (theme.style === "classic") {
    const slots: PaintingSlot[] = [
      { position: [-0.91, 1.66, -1.52], rotation: [0, 0, 0], scale: 0.82 },
      { position: [0.91, 1.66, -1.52], rotation: [0, 0, 0], scale: 0.82 },
      { position: [-1.52, 1.66, 0.91], rotation: [0, Math.PI / 2, 0], scale: 0.82 },
      { position: [-1.52, 1.66, -0.91], rotation: [0, Math.PI / 2, 0], scale: 0.82 },
    ];
    return slots.slice(0, count);
  }
  const slots: PaintingSlot[] = [
    { position: [-0.68, 1.66, -1.52], rotation: [0, 0, 0], scale: 0.94 },
    { position: [0.76, 1.66, -1.52], rotation: [0, 0, 0], scale: 0.92 },
    { position: [-1.52, 1.66, 0.76], rotation: [0, Math.PI / 2, 0], scale: 0.92 },
    { position: [-1.52, 1.66, -0.68], rotation: [0, Math.PI / 2, 0], scale: 0.92 },
  ];
  return slots.slice(0, count);
}
