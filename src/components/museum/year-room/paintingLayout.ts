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

/** Spread projects across the two gallery walls without overlapping the doorway. */
export function paintingSlotsFor(year: ArchiveYear, projects: HackHiveProject[]): PaintingSlot[] {
  const leftCount = Math.ceil(projects.length / 2);
  const left = projects.slice(0, leftCount);
  const right = projects.slice(leftCount);
  return [...layoutWall("left", left, year), ...layoutWall("right", right, year)];
}

function layoutWall(wall: WallSide, projects: HackHiveProject[], year: ArchiveYear): PaintingSlot[] {
  if (!projects.length) return [];
  const portrait = year !== 2025;
  const baseW = portrait ? (year === 2026 ? 0.95 : 1.0) : 1.35;
  const baseH = portrait ? (year === 2026 ? 1.2 : 1.28) : 0.9;
  const inset = 0.09;
  // Leave the arch/doorway corner clear on both walls (arch sits near origin).
  const archClear = year === 2025 ? 0.28 : 0.46;
  const start = wall === "left" ? ROOM_SIZE * Math.max(0.48, archClear) : ROOM_SIZE * (year === 2025 ? 0.18 : 0.44);
  const end = ROOM_SIZE * 0.92;
  const span = end - start;
  const yBase = WALL_HEIGHT * 0.55;

  return projects.map((project, index) => {
    const count = projects.length;
    const t = count === 1 ? 0.5 : index / (count - 1);
    const along = start + t * span;
    const scale = count > 4 ? 0.82 + (index % 2) * 0.06 : 0.9 + (index % 3) * 0.05;
    const width = baseW * scale;
    const height = baseH * scale;
    // Stagger height slightly on crowded walls so frames don't feel grid-stuck.
    const y = count > 3 ? yBase + ((index % 2) * 0.18 - 0.08) : yBase;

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
