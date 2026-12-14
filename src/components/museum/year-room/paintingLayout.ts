import type { HackHiveProject } from "@/types/hackhive";
import { paintingMarginNearCorner, type WallSide } from "./wallOccupancy";
import {
  GALLERY_Y_MAX,
  GALLERY_Y_MIN,
  ROOM_SIZE,
  type ArchiveYear,
} from "./themes";

export type { WallSide };

export type PaintingSlot = {
  id: string;
  project: HackHiveProject;
  wall: WallSide;
  position: [number, number, number];
  rotation: [number, number, number];
  width: number;
  height: number;
};

/** Minimum clear gap between adjacent canvases (clears thick frames on both sides). */
const MIN_FRAME_GAP = 0.26;

/**
 * Spread projects evenly across both gallery walls as hero paintings.
 * Fills most of the height between wainscot and crown; packs along the wall
 * without overlaps. ~2–2.5× prior area at typical counts.
 */
export function paintingSlotsFor(year: ArchiveYear, projects: HackHiveProject[]): PaintingSlot[] {
  if (!projects.length) return [];
  const leftCount = Math.ceil(projects.length / 2);
  const left = projects.slice(0, leftCount);
  const right = projects.slice(leftCount);
  return [...layoutWall("left", left, year), ...layoutWall("right", right, year)];
}

function layoutWall(wall: WallSide, projects: HackHiveProject[], year: ArchiveYear): PaintingSlot[] {
  if (!projects.length) return [];
  const landscape = year === 2025;
  const count = projects.length;

  // Leave room for picture light (~0.18) and name plaque (~0.32) outside the canvas.
  const maxCanvasH = GALLERY_Y_MAX - GALLERY_Y_MIN - 0.48;
  // Hero sizes: portrait ~2.15 tall, landscape ~1.65 tall (~2–2.5×+ prior area).
  let height = Math.min(maxCanvasH, landscape ? 1.65 : 2.15);
  let width = landscape ? height * 1.52 : height * 0.8;

  const gapTarget = count >= 5 ? 0.3 : count === 4 ? 0.34 : 0.4;
  const marginNearCorner = paintingMarginNearCorner();
  const marginFar = ROOM_SIZE * 0.1;
  const start = marginNearCorner;
  const end = ROOM_SIZE - marginFar;
  const span = Math.max(0.5, end - start);

  // Prefer the target gap; never shrink below MIN_FRAME_GAP so frames never collide.
  // When the wall is crowded, shrink canvases instead of collapsing the gap.
  let gap = gapTarget;
  const neededIdeal = count * width + (count - 1) * gap;
  if (neededIdeal > span) {
    gap = Math.max(MIN_FRAME_GAP, Math.min(gapTarget, span / Math.max(count * 4, 1)));
    const canvasBudget = span - (count - 1) * gap;
    const maxW = canvasBudget / count;
    if (maxW < width) {
      width = maxW;
      height = landscape ? width / 1.55 : width / 0.78;
    }
  }

  const used = count * width + (count - 1) * gap;
  const origin = start + (span - used) / 2;
  // Center the canvas in the gallery band (plaque hangs below, light above).
  const y = (GALLERY_Y_MIN + GALLERY_Y_MAX) / 2 + 0.06;
  const inset = 0.1;

  return projects.map((project, index) => {
    const along = origin + width / 2 + index * (width + gap);
    if (wall === "left") {
      return {
        id: project.id,
        project,
        wall,
        position: [inset, y, along] as [number, number, number],
        rotation: [0, Math.PI / 2, 0] as [number, number, number],
        width,
        height,
      };
    }
    return {
      id: project.id,
      project,
      wall,
      position: [along, y, inset] as [number, number, number],
      rotation: [0, 0, 0] as [number, number, number],
      width,
      height,
    };
  });
}
