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

/**
 * Shared wall-prop placements — painting layout clears these bands.
 * Floor props (pedestals, cases, benches) are not listed here.
 */
export const WALL_PROP_PLACEMENTS = {
  2024: {
    /** Sconces on the far ends of the wainscot — clear of the hero painting row. */
    sconces: [
      // Sit on the wainscot rail (~human-scale) even as WALL_HEIGHT grows.
      { wall: "left" as const, along: ROOM_SIZE * 0.12, y: 0.9 },
      { wall: "right" as const, along: ROOM_SIZE * 0.12, y: 0.9 },
    ],
  },
  2026: {
    /**
     * Light-strip portal on the left wall far end (away from the open corner).
     * alongHalf covers the arch width so paintings stay clear.
     */
    portal: { wall: "left" as const, along: ROOM_SIZE * 0.9, y: WALL_HEIGHT * 0.42, alongHalf: 0.85 },
  },
} as const;

/** Near-corner clearance for wall layout (even when no reserved props). */
function paintingMarginNearCorner(): number {
  return ROOM_SIZE * 0.1;
}

/** Far-end clearance; grows when a wall prop reserves the far band. */
export function paintingMarginFar(year: ArchiveYear, wall: WallSide): number {
  const bands = wallPropBands(year).filter((band) => band.wall === wall && band.along > ROOM_SIZE * 0.55);
  let margin = ROOM_SIZE * 0.1;
  for (const band of bands) {
    const fromEnd = ROOM_SIZE - (band.along - band.alongHalf) + 0.18;
    margin = Math.max(margin, fromEnd);
  }
  return margin;
}

/** Near-corner clearance; grows when a wall prop reserves the near band. */
export function paintingMarginNear(year: ArchiveYear, wall: WallSide): number {
  const bands = wallPropBands(year).filter((band) => band.wall === wall && band.along <= ROOM_SIZE * 0.55);
  let margin = paintingMarginNearCorner();
  for (const band of bands) {
    margin = Math.max(margin, band.along + band.alongHalf + 0.18);
  }
  return margin;
}

/** Name-plaque band under a painting (matches ProjectPainting plaque placement). */
export function plaqueBands(slots: PaintingFootprint[]): WallBand[] {
  return slots.map((slot) => {
    const along = slot.wall === "left" ? slot.position[2] : slot.position[0];
    const y = slot.position[1] - slot.height / 2 - 0.22;
    return {
      wall: slot.wall,
      along,
      alongHalf: Math.min(slot.width * 0.48, 0.9),
      yMin: y - 0.2,
      yMax: y + 0.2,
    };
  });
}

export function wallPropBands(year: ArchiveYear): WallBand[] {
  if (year === 2024) {
    // Sconce mesh is 0.32 tall centered on y — keep the band tight to the fixture.
    return WALL_PROP_PLACEMENTS[2024].sconces.map((sconce) => ({
      wall: sconce.wall,
      along: sconce.along,
      alongHalf: 0.12,
      yMin: sconce.y - 0.2,
      yMax: sconce.y + 0.2,
    }));
  }
  if (year === 2026) {
    const portal = WALL_PROP_PLACEMENTS[2026].portal;
    return [
      {
        wall: portal.wall,
        along: portal.along,
        alongHalf: portal.alongHalf,
        yMin: 0.15,
        yMax: WALL_HEIGHT - 0.1,
      },
    ];
  }
  // 2025: no reserved wall props (banners removed).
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
      // Frame thickness (~0.1) only — gap between canvases clears the rest.
      alongHalf: slot.width / 2 + 0.08,
      yMin: y - slot.height / 2 - 0.42,
      yMax: y + slot.height / 2 + 0.28,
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
