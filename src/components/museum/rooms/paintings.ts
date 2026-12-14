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

/** Year banner only — used on the three-room selection for a lighter scene. */
export function selectionPaintingsForYear(collections: ArchiveCollection[], year: MuseumYear): RoomPainting[] {
  const projects = paintingsForYear(collections, year).filter((p) => p.kind === "project").slice(0, 3);
  return [{ id: `banner-${year}`, title: `${year} HackHive`, kind: "banner" }, ...projects];
}

/** Year banner plus every project for that year (year view). */
export function paintingsForYear(collections: ArchiveCollection[], year: MuseumYear): RoomPainting[] {
  const collection = collections.find((entry) => entry.year === year);
  const projects = collection?.projects ?? [];
  return [
    { id: `banner-${year}`, title: `${year} HackHive`, kind: "banner" },
    ...projects.map((project) => toPainting(project)),
  ];
}

export function projectPaintingImage(project: HackHiveProject): string | undefined {
  if (project.thumbnail) return project.thumbnail;
  if (project.youtubeId) return `https://img.youtube.com/vi/${project.youtubeId}/hqdefault.jpg`;
  return undefined;
}

function toPainting(project: HackHiveProject): RoomPainting {
  return {
    id: project.id,
    projectId: project.id,
    title: project.title,
    kind: "project",
    thumbnail: projectPaintingImage(project),
  };
}

/**
 * Lay paintings across the two visible walls (back + left).
 * Scales down slightly as the count grows so 9–10 still fit cleanly.
 */
export function paintingLayouts(theme: RoomTheme, count: number): PaintingSlot[] {
  if (count <= 0) return [];
  const scale = count > 8 ? 0.72 : count > 6 ? 0.8 : count > 4 ? 0.88 : 1;
  const backCols = Math.min(4, Math.ceil(count * 0.55));
  const leftCols = count - backCols;
  const slots: PaintingSlot[] = [];

  for (let i = 0; i < backCols; i++) {
    const t = backCols === 1 ? 0.5 : i / (backCols - 1);
    const x = -1.15 + t * 2.35;
    const y = 1.35 + (i % 2 === 0 ? 0.12 : -0.08);
    slots.push({
      position: [x, y, -1.55],
      rotation: [0, 0, 0],
      scale: scale * (theme.style === "modern" ? 0.92 : 1),
    });
  }

  for (let i = 0; i < leftCols; i++) {
    const t = leftCols === 1 ? 0.5 : i / (leftCols - 1);
    const z = 1.15 - t * 2.2;
    const y = 1.4 + (i % 2 === 0 ? 0.05 : -0.1);
    slots.push({
      position: [-1.55, y, z],
      rotation: [0, Math.PI / 2, 0],
      scale: scale * 0.95,
    });
  }

  return slots.slice(0, count);
}
