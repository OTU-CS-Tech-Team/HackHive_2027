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

/** Lay preview paintings cleanly across the two visible walls without prop overlap. */
export function paintingLayouts(theme: RoomTheme, count: number): PaintingSlot[] {
  if (count <= 0) return [];
  if (theme.style === "grand") {
    const slots: PaintingSlot[] = [
      { position: [-1.52, 1.6, 0.72], rotation: [0, Math.PI / 2, 0], scale: 1.02 },
      { position: [-1.52, 1.6, -0.62], rotation: [0, Math.PI / 2, 0], scale: 0.94 },
      { position: [-1.05, 1.62, -1.52], rotation: [0, 0, 0], scale: 0.86 },
      { position: [1.05, 1.62, -1.52], rotation: [0, 0, 0], scale: 0.86 },
    ];
    return slots.slice(0, count);
  }
  if (theme.style === "classic") {
    const slots: PaintingSlot[] = [
      { position: [-0.88, 1.6, -1.52], rotation: [0, 0, 0], scale: 0.98 },
      { position: [0.88, 1.6, -1.52], rotation: [0, 0, 0], scale: 0.92 },
      { position: [-1.52, 1.6, 0.88], rotation: [0, Math.PI / 2, 0], scale: 0.92 },
      { position: [-1.52, 1.6, -0.88], rotation: [0, Math.PI / 2, 0], scale: 0.92 },
    ];
    return slots.slice(0, count);
  }
  const slots: PaintingSlot[] = [
    { position: [-0.74, 1.6, -1.52], rotation: [0, 0, 0], scale: 1.02 },
    { position: [0.74, 1.6, -1.52], rotation: [0, 0, 0], scale: 0.96 },
    { position: [-1.52, 1.6, 0.74], rotation: [0, Math.PI / 2, 0], scale: 0.96 },
    { position: [-1.52, 1.6, -0.74], rotation: [0, Math.PI / 2, 0], scale: 0.96 },
  ];
  return slots.slice(0, count);
}
