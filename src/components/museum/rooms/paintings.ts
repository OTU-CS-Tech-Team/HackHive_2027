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

/** Compact WebP wall-painting thumbs (<=160px) under /public/museum/paintings. */
const LOCAL_PAINTING_THUMBS: Record<string, string> = {
  pantrypal: "/museum/paintings/pantrypal.webp",
  ecosort: "/museum/paintings/ecosort.webp",
  "trash-it": "/museum/paintings/trash-it.webp",
  "nexus-ai": "/museum/paintings/nexus-ai.webp",
  rotify: "/museum/paintings/rotify.webp",
  rosetta: "/museum/paintings/rosetta.webp",
  "neuro-detect": "/museum/paintings/neuro-detect.webp",
  "doug-the-poker-bot": "/museum/paintings/doug-the-poker-bot.webp",
  "flash-ai": "/museum/paintings/flash-ai.webp",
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
  const local = LOCAL_PAINTING_THUMBS[project.id];
  if (local) return local;
  if (project.thumbnail) return project.thumbnail;
  return undefined;
}

function pickPreviewProjects(projects: HackHiveProject[]): HackHiveProject[] {
  const awarded = projects.filter((project) => Boolean(project.award));
  const pool = awarded.length >= 2 ? awarded : projects;
  return pool.slice(0, 3);
}

/** Lay a few preview paintings across the two visible walls. */
export function paintingLayouts(theme: RoomTheme, count: number): PaintingSlot[] {
  if (count <= 0) return [];
  const back: PaintingSlot[] = [
    { position: [-0.75, 1.5, -1.52], rotation: [0, 0, 0], scale: theme.style === "modern" ? 0.95 : 1.05 },
    { position: [0.45, 1.42, -1.52], rotation: [0, 0, 0], scale: 0.9 },
    { position: [1.25, 1.38, -1.52], rotation: [0, 0, 0], scale: 0.8 },
  ];
  const left: PaintingSlot[] = [
    { position: [-1.52, 1.48, 0.85], rotation: [0, Math.PI / 2, 0], scale: 0.95 },
    { position: [-1.52, 1.4, -0.2], rotation: [0, Math.PI / 2, 0], scale: 0.85 },
  ];
  if (theme.style === "grand") return [...left.slice(0, 1), ...back.slice(0, Math.max(0, count - 1))].slice(0, count);
  if (theme.style === "classic") return [...back.slice(0, 2), ...left.slice(0, Math.max(0, count - 2))].slice(0, count);
  return [...back.slice(0, 2), ...left.slice(0, Math.max(0, count - 2))].slice(0, count);
}
