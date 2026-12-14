import { ROOM_SIZE, WALL_HEIGHT, type ArchiveYear } from "./themes";

export type WallSide = "left" | "right";

/** Axis-aligned band on a gallery wall (along-wall × height). */
export type WallBand = {
  wall: WallSide;
  /** Centre along the wall (Z on left wall, X on right wall). */
  along: number;
  alongHalf: number;
  yMin: number;
  yMax: number;
};

type PaintingFootprint = {
  wall: WallSide;
  position: [number, number, number];
  width: number;
  height: number;
};

/** Shared wall-prop placements — painting layout clears these bands. */
export const WALL_PROP_PLACEMENTS = {
  2024: {
    /** Decorative sconces sit on the wainscot, below the painting eye line. */
    sconces: [
      { wall: "left" as const, along: ROOM_SIZE * 0.55, y: 0.72 },
      { wall: "right" as const, along: ROOM_SIZE * 0.55, y: 0.72 },
    ],
  },
  2025: {
    /** Banners tucked into the near-corner so the painting row stays clear. */
    banners: [
      { wall: "left" as const, along: 0.52, y: WALL_HEIGHT - 0.15 },
      { wall: "right" as const, along: 0.52, y: WALL_HEIGHT - 0.15 },
    ],
  },
} as const;

/** Near-corner margin so banners (2025) never sit under a painting. */
export function paintingMarginNearCorner(year: ArchiveYear): number {
  if (year === 2025) return 1.2;
  return ROOM_SIZE * 0.14;
}

export function wallPropBands(year: ArchiveYear): WallBand[] {
  if (year === 2024) {
    return WALL_PROP_PLACEMENTS[2024].sconces.map((sconce) => ({
      wall: sconce.wall,
      along: sconce.along,
      alongHalf: 0.2,
      yMin: sconce.y - 0.28,
      yMax: sconce.y + 0.28,
    }));
  }
  if (year === 2025) {
    return WALL_PROP_PLACEMENTS[2025].banners.map((banner) => ({
      wall: banner.wall,
      along: banner.along,
      alongHalf: 0.42,
      yMin: 1.35,
      yMax: WALL_HEIGHT,
    }));
  }
  return [];
}

/** Painting footprint including frame, picture light, and name plaque. */
export function paintingBands(slots: PaintingFootprint[]): WallBand[] {
  return slots.map((slot) => {
    const along = slot.wall === "left" ? slot.position[2] : slot.position[0];
    const y = slot.position[1];
    return {
      wall: slot.wall,
      along,
      alongHalf: slot.width / 2 + 0.08,
      yMin: y - slot.height / 2 - 0.3,
      yMax: y + slot.height / 2 + 0.22,
    };
  });
}

export function bandsOverlap(a: WallBand, b: WallBand): boolean {
  if (a.wall !== b.wall) return false;
  const alongHit = Math.abs(a.along - b.along) < a.alongHalf + b.alongHalf;
  const yHit = a.yMin < b.yMax && b.yMin < a.yMax;
  return alongHit && yHit;
}

/** True when any wall prop band intersects any painting band. */
export function propsOverlapPaintings(year: ArchiveYear, slots: PaintingFootprint[]): boolean {
  const props = wallPropBands(year);
  const paintings = paintingBands(slots);
  for (const prop of props) {
    for (const painting of paintings) {
      if (bandsOverlap(prop, painting)) return true;
    }
  }
  return false;
}
