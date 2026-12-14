import type { HackHiveProject } from "@/types/hackhive";
import { paintingMarginNearCorner, type WallSide } from "./wallOccupancy";
import { ROOM_SIZE, WALL_HEIGHT, type ArchiveYear } from "./themes";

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

/**
 * Spread projects evenly across both gallery walls.
 * Paintings sit flush on the wall at a shared eye height with even spacing and no overlaps.
 * Near-corner margin clears year-specific wall props (banners, etc.).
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
  const baseW = landscape ? 1.28 : 0.92;
  const baseH = landscape ? 0.82 : 1.15;
  // Scale down when crowded so frames never overlap.
  const scale = count >= 5 ? 0.78 : count === 4 ? 0.86 : count === 3 ? 0.94 : 1;
  const width = baseW * scale;
  const height = baseH * scale;
  const gap = count >= 4 ? 0.22 : 0.32;
  // Sit just outside the wall box face (~0.07) so frames read flush, not floating.
  const inset = 0.09;
  const y = WALL_HEIGHT * 0.54;

  const marginNearCorner = paintingMarginNearCorner(year);
  const marginFar = ROOM_SIZE * 0.14;
  const start = marginNearCorner;
  const end = ROOM_SIZE - marginFar;
  const span = Math.max(0.5, end - start);
  const totalWidth = count * width + (count - 1) * gap;
  const pack = Math.min(1, span / Math.max(totalWidth, 0.01));
  const used = totalWidth * pack;
  const origin = start + (span - used) / 2;

  return projects.map((project, index) => {
    const along = origin + (width * pack) / 2 + index * (width * pack + gap * pack);
    if (wall === "left") {
      return {
        id: project.id,
        project,
        wall,
        position: [inset, y, along] as [number, number, number],
        rotation: [0, Math.PI / 2, 0] as [number, number, number],
        width: width * pack,
        height: height * pack,
      };
    }
    return {
      id: project.id,
      project,
      wall,
      position: [along, y, inset] as [number, number, number],
      rotation: [0, 0, 0] as [number, number, number],
      width: width * pack,
      height: height * pack,
    };
  });
}
