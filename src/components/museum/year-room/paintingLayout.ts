import type { HackHiveProject } from "@/types/hackhive";
import { paintingMarginFar, paintingMarginNear, type WallSide } from "./wallOccupancy";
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
export function paintingSlotsFor(
  year: ArchiveYear,
  projects: HackHiveProject[],
  opts?: { gapBoost?: number },
): PaintingSlot[] {
  if (!projects.length) return [];
  const leftCount = Math.ceil(projects.length / 2);
  const left = projects.slice(0, leftCount);
  const right = projects.slice(leftCount);
  const gapBoost = opts?.gapBoost ?? 0;
  return [
    ...layoutWall("left", left, year, gapBoost),
    ...layoutWall("right", right, year, gapBoost),
  ];
}

function layoutWall(
  wall: WallSide,
  projects: HackHiveProject[],
  year: ArchiveYear,
  gapBoost = 0,
): PaintingSlot[] {
  if (!projects.length) return [];
  const landscape = year === 2025;
  const count = projects.length;

  // Leave room for picture light (~0.18) and name plaque (~0.32) outside the canvas.
  const maxCanvasH = GALLERY_Y_MAX - GALLERY_Y_MIN - 0.55;
  // Hero sizes with breathing room under the crown (not jammed to the top trim).
  let height = Math.min(maxCanvasH, landscape ? 1.55 : 1.95);
  let width = landscape ? height * 1.52 : height * 0.8;

  // Prefer even spacing — slightly wider gaps so paintings don't feel packed.
  const gapTarget = (count >= 5 ? 0.36 : count === 4 ? 0.42 : 0.5) + gapBoost;
  const start = paintingMarginNear(year, wall);
  const end = ROOM_SIZE - paintingMarginFar(year, wall);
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
  // Sit mid-wall: clear air above the crown and below toward the wainscot.
  const y = (GALLERY_Y_MIN + GALLERY_Y_MAX) / 2 - 0.08;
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
