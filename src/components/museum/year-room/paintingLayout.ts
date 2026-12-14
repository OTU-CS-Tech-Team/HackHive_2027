import type { HackHiveProject } from "@/types/hackhive";
import { ROOM_SIZE, WALL_HEIGHT, type ArchiveYear } from "./themes";

export type WallSide = "left" | "right";

export type PaintingSlot = {
  id: string;
  project: HackHiveProject;
  wall: WallSide;
  position: [number, number, number];
  rotation: [number, number, number];
  width: number;
  height: number;
};

/** Spread projects across the two gallery walls without overlapping. */
export function paintingSlotsFor(year: ArchiveYear, projects: HackHiveProject[]): PaintingSlot[] {
  const leftCount = year === 2026 ? Math.ceil(projects.length / 2) : Math.ceil(projects.length / 2);
  const left = projects.slice(0, leftCount);
  const right = projects.slice(leftCount);

  return [
    ...layoutWall("left", left, year),
    ...layoutWall("right", right, year),
  ];
}

function layoutWall(wall: WallSide, projects: HackHiveProject[], year: ArchiveYear): PaintingSlot[] {
  if (!projects.length) return [];
  const portrait = year !== 2025;
  const baseW = portrait ? 1.05 : 1.45;
  const baseH = portrait ? 1.35 : 0.95;
  const inset = 0.08;
  const y = WALL_HEIGHT * 0.52;
  const span = ROOM_SIZE * 0.72;
  const start = ROOM_SIZE * 0.14;

  return projects.map((project, index) => {
    const t = projects.length === 1 ? 0.5 : index / (projects.length - 1);
    const along = start + t * span;
    // Slight size variety so walls feel curated.
    const scale = 0.88 + (index % 3) * 0.08;
    const width = baseW * scale;
    const height = baseH * scale;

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
