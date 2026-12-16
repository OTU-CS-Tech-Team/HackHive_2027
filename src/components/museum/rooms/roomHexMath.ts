import type { MuseumYear } from "./roomThemes";
import { ROOM_CUBE, ROOM_ORDER } from "./roomThemes";

export type HexPoint = { x: number; y: number };

/** Keep in sync with `MuseumRoom` / `ROOM_SIZE`. */
export const HEX_ROOM_SIZE = ROOM_CUBE;

type RoomPlace = { position: [number, number, number]; scale: number };

/**
 * Six silhouette corners of a cutaway cube (floor y=0…S, xz centred) under an
 * isometric view along (+x,+y,+z). Order is CW around the hex outline.
 * Plain tuples so still/math code does not need the `three` package.
 */
export function isoCubeHexCornerTuples(size = HEX_ROOM_SIZE): [number, number, number][] {
  const h = size / 2;
  return [
    [-h, size, -h],
    [h, size, -h],
    [h, 0, -h],
    [h, 0, h],
    [-h, 0, h],
    [-h, size, h],
  ];
}

/** Iso screen projection (matches FitCamera look-along (+1,+1,+1)). */
export function projectIsoXYZ(x: number, y: number, z: number): HexPoint {
  return {
    x: x - z,
    y: y * Math.SQRT2 - (x + z),
  };
}

export function polygonCentroid(points: HexPoint[]): HexPoint {
  if (points.length === 0) return { x: 0, y: 0 };
  let x = 0;
  let y = 0;
  for (const p of points) {
    x += p.x;
    y += p.y;
  }
  return { x: x / points.length, y: y / points.length };
}

/**
 * Adjacent iso-cube silhouettes overlap where shared walls project through a
 * neighbour. Clip each hex to the Voronoi cell of its centroid so seams are a
 * single shared edge (perpendicular bisector) with no ambiguous interior.
 */
export function clipToVoronoiCells(polys: Record<MuseumYear, HexPoint[]>): Record<MuseumYear, HexPoint[]> {
  const centroids = Object.fromEntries(
    ROOM_ORDER.map((year) => [year, polygonCentroid(polys[year])]),
  ) as Record<MuseumYear, HexPoint>;
  const out = {} as Record<MuseumYear, HexPoint[]>;
  for (const year of ROOM_ORDER) {
    let clipped = polys[year].map((p) => ({ ...p }));
    for (const other of ROOM_ORDER) {
      if (other === year) continue;
      clipped = clipToBisector(clipped, centroids[year], centroids[other]);
    }
    out[year] = clipped.length >= 3 ? clipped : polys[year];
  }
  return out;
}

/** Keep the half-plane of points closer to `self` than to `other`. */
function clipToBisector(poly: HexPoint[], self: HexPoint, other: HexPoint): HexPoint[] {
  const inside = (p: HexPoint) => {
    const dSelf = (p.x - self.x) ** 2 + (p.y - self.y) ** 2;
    const dOther = (p.x - other.x) ** 2 + (p.y - other.y) ** 2;
    return dSelf <= dOther + 1e-9;
  };
  const mid = { x: (self.x + other.x) / 2, y: (self.y + other.y) / 2 };
  const axis = { x: other.x - self.x, y: other.y - self.y };
  const intersect = (a: HexPoint, b: HexPoint): HexPoint => {
    const ab = { x: b.x - a.x, y: b.y - a.y };
    const denom = ab.x * axis.x + ab.y * axis.y;
    if (Math.abs(denom) < 1e-12) return { ...a };
    const t = ((mid.x - a.x) * axis.x + (mid.y - a.y) * axis.y) / denom;
    return { x: a.x + ab.x * t, y: a.y + ab.y * t };
  };

  const result: HexPoint[] = [];
  if (poly.length === 0) return result;
  for (let i = 0; i < poly.length; i += 1) {
    const cur = poly[i];
    const prev = poly[(i + poly.length - 1) % poly.length];
    const curIn = inside(cur);
    const prevIn = inside(prev);
    if (curIn) {
      if (!prevIn) result.push(intersect(prev, cur));
      result.push(cur);
    } else if (prevIn) {
      result.push(intersect(prev, cur));
    }
  }
  return result;
}

function isoCentroids(worlds: Record<MuseumYear, RoomPlace>, size = HEX_ROOM_SIZE): Record<MuseumYear, HexPoint> {
  const out = {} as Record<MuseumYear, HexPoint>;
  for (const year of ROOM_ORDER) {
    const { position, scale } = worlds[year];
    const [ox, oy, oz] = position;
    const pts = isoCubeHexCornerTuples(size * scale).map(([x, y, z]) => projectIsoXYZ(x + ox, y + oy, z + oz));
    out[year] = polygonCentroid(pts);
  }
  return out;
}

/**
 * Resolve which room owns a world-space hit. Full cube silhouettes overlap at
 * shared walls; the nearest room centroid in iso-screen space wins (same seam
 * rule as Voronoi-clipped still polygons).
 */
export function yearAtWorldXYZ(
  x: number,
  y: number,
  z: number,
  worlds: Record<MuseumYear, RoomPlace>,
  size = HEX_ROOM_SIZE,
): MuseumYear {
  const iso = projectIsoXYZ(x, y, z);
  const centroids = isoCentroids(worlds, size);
  let best: MuseumYear = ROOM_ORDER[0];
  let bestDist = Infinity;
  for (const year of ROOM_ORDER) {
    const c = centroids[year];
    const d = (iso.x - c.x) ** 2 + (iso.y - c.y) ** 2;
    if (d < bestDist) {
      bestDist = d;
      best = year;
    }
  }
  return best;
}

/**
 * Screen-space hex polygons (percent of the still / canvas frame) for each year.
 * Silhouette corners, Voronoi-clipped so shared seams do not double-hit.
 */
export function computeRoomHexPercents(
  worlds: Record<MuseumYear, RoomPlace>,
  size = HEX_ROOM_SIZE,
): Record<MuseumYear, HexPoint[]> {
  const projected: Record<MuseumYear, HexPoint[]> = {
    2024: [],
    2025: [],
    2026: [],
  };
  const all: HexPoint[] = [];
  for (const year of ROOM_ORDER) {
    const { position, scale } = worlds[year];
    const [ox, oy, oz] = position;
    const pts = isoCubeHexCornerTuples(size * scale).map(([x, y, z]) => projectIsoXYZ(x + ox, y + oy, z + oz));
    projected[year] = pts;
    all.push(...pts);
  }
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const p of all) {
    minX = Math.min(minX, p.x);
    maxX = Math.max(maxX, p.x);
    minY = Math.min(minY, p.y);
    maxY = Math.max(maxY, p.y);
  }
  const padX = (maxX - minX) * 0.08;
  const padY = (maxY - minY) * 0.08;
  minX -= padX;
  maxX += padX;
  minY -= padY;
  maxY += padY;
  const w = Math.max(maxX - minX, 1e-6);
  const h = Math.max(maxY - minY, 1e-6);
  const toPct = (p: HexPoint): HexPoint => ({
    x: ((p.x - minX) / w) * 100,
    y: (1 - (p.y - minY) / h) * 100,
  });
  const percentPolys: Record<MuseumYear, HexPoint[]> = {
    2024: projected[2024].map(toPct),
    2025: projected[2025].map(toPct),
    2026: projected[2026].map(toPct),
  };
  return clipToVoronoiCells(percentPolys);
}

export function hexClipPath(points: HexPoint[]): string {
  return `polygon(${points.map((pt) => `${pt.x.toFixed(2)}% ${pt.y.toFixed(2)}%`).join(", ")})`;
}

export function pointInHexPercent(point: HexPoint, hex: HexPoint[]): boolean {
  let inside = false;
  for (let i = 0, j = hex.length - 1; i < hex.length; j = i, i += 1) {
    const xi = hex[i].x;
    const yi = hex[i].y;
    const xj = hex[j].x;
    const yj = hex[j].y;
    const denom = yj - yi || 1e-12;
    const intersect = yi > point.y !== yj > point.y && point.x < ((xj - xi) * (point.y - yi)) / denom + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

export function yearAtStillPercent(
  point: HexPoint,
  hexes: Record<MuseumYear, HexPoint[]>,
): MuseumYear | null {
  const hits = ROOM_ORDER.filter((year) => pointInHexPercent(point, hexes[year]));
  if (hits.length === 0) return null;
  if (hits.length === 1) return hits[0];
  let best: MuseumYear = hits[0];
  let bestDist = Infinity;
  for (const year of hits) {
    const c = polygonCentroid(hexes[year]);
    const d = (point.x - c.x) ** 2 + (point.y - c.y) ** 2;
    if (d < bestDist) {
      bestDist = d;
      best = year;
    }
  }
  return best;
}
