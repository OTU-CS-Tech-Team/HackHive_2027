import { describe, expect, it } from "vitest";
import {
  paintingsForYear,
  selectionPaintingsForYear,
  paintingLayouts,
} from "@/components/museum/rooms/paintings";
import { MUSEUM_YEAR_HREF, museumYearHref } from "@/components/museum/rooms/museumNav";
import {
  computeRoomHexPercents,
  isoCubeHexCornerTuples,
  pointInHexPercent,
  projectIsoXYZ,
  yearAtStillPercent,
} from "@/components/museum/rooms/roomHexMath";
import { ROOM_LAYOUT, ROOM_ORDER, ROOM_THEMES, ROOM_WORLD } from "@/components/museum/rooms/roomThemes";
import type { ArchiveCollection } from "@/data/hackhive";

const sample: ArchiveCollection[] = [
  {
    year: 2024,
    title: "2024 HackHive Winners",
    projects: [
      { id: "a", title: "Alpha", description: "A", year: 2024 },
      { id: "b", title: "Beta", description: "B", year: 2024 },
      { id: "c", title: "Gamma", description: "C", year: 2024 },
      { id: "d", title: "Delta", description: "D", year: 2024 },
    ],
  },
  {
    year: 2025,
    title: "2025 HackHive Winners",
    projects: [{ id: "e", title: "Echo", description: "E", year: 2025, award: "First" }],
  },
  {
    year: 2026,
    title: "2026 HackHive Winners",
    projects: [],
  },
];

describe("museum room helpers", () => {
  it("maps years to the reviewed Figma looks", () => {
    expect(ROOM_THEMES[2024].style).toBe("grand");
    expect(ROOM_THEMES[2025].style).toBe("classic");
    expect(ROOM_THEMES[2026].style).toBe("modern");
    expect(ROOM_ORDER).toEqual([2024, 2026, 2025]);
  });

  it("builds a year banner plus up to three preview projects", () => {
    const paintings = selectionPaintingsForYear(sample, 2024);
    expect(paintings[0]).toMatchObject({ kind: "banner", title: "2024 HackHive" });
    expect(paintings.filter((p) => p.kind === "project")).toHaveLength(3);
    expect(paintingsForYear(sample, 2024)).toEqual(paintings);
  });

  it("prefers awarded projects when present", () => {
    const paintings = selectionPaintingsForYear(sample, 2025);
    expect(paintings.map((p) => p.title)).toEqual(["2025 HackHive", "Echo"]);
  });

  it("exposes path deep links for year rooms", () => {
    expect(MUSEUM_YEAR_HREF).toEqual({
      2024: "/hackhive/archive/2024",
      2025: "/hackhive/archive/2025",
      2026: "/hackhive/archive/2026",
    });
    expect(museumYearHref(2024)).toBe("/hackhive/archive/2024");
  });

  it("keeps Figma slot layout percentages as a legacy reference", () => {
    expect(ROOM_LAYOUT.topLeft.width).toBeTruthy();
    expect(ROOM_LAYOUT.bottom.top).toBeTruthy();
  });

  it("lays out preview painting slots", () => {
    expect(paintingLayouts(ROOM_THEMES[2024], 4).length).toBeLessThanOrEqual(4);
  });

  it("keeps all three rooms at the same world scale", () => {
    expect(ROOM_WORLD[2024].scale).toBe(1);
    expect(ROOM_WORLD[2025].scale).toBe(1);
    expect(ROOM_WORLD[2026].scale).toBe(1);
  });

  it("tiles the three rooms as an isometric honeycomb (shared hex edges)", () => {
    const a = ROOM_WORLD[2024].position;
    const b = ROOM_WORLD[2026].position;
    const c = ROOM_WORLD[2025].position;
    // Same screen row for 2024/2026 (iso: x+z constant), 2025 one step south in xz.
    expect(a[0] + a[2]).toBeCloseTo(b[0] + b[2], 5);
    expect(c[0] + c[2]).toBeCloseTo(a[0] + a[2] + 3.2, 5);
    // Horizontally centred under the pair (iso: x−z).
    expect(c[0] - c[2]).toBeCloseTo(0, 5);
    expect((a[0] - a[2] + (b[0] - b[2])) / 2).toBeCloseTo(0, 5);
    // Equal view-depth so cutaways are not occluded (2025 sunk by ROOM_CUBE).
    expect(a[0] + a[1] + a[2]).toBeCloseTo(b[0] + b[1] + b[2], 5);
    expect(c[0] + c[1] + c[2]).toBeCloseTo(a[0] + a[1] + a[2], 5);
    expect(c[1]).toBeCloseTo(-3.2, 5);
  });

  it("keeps raw room silhouette hexes touching without interior overlap", () => {
    // Unclipped cube silhouettes (before Voronoi) — equal view-depth layout
    // must already be non-overlapping so cutaways do not cover each other.
    const polys = Object.fromEntries(
      ROOM_ORDER.map((year) => {
        const [ox, oy, oz] = ROOM_WORLD[year].position;
        const pts = isoCubeHexCornerTuples(3.2).map(([x, y, z]) => projectIsoXYZ(x + ox, y + oy, z + oz));
        return [year, pts];
      }),
    ) as Record<(typeof ROOM_ORDER)[number], { x: number; y: number }[]>;
    const all = ROOM_ORDER.flatMap((year) => polys[year]);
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
    const w = Math.max(maxX - minX, 1e-6);
    const h = Math.max(maxY - minY, 1e-6);
    const pct = Object.fromEntries(
      ROOM_ORDER.map((year) => [
        year,
        polys[year].map((p) => ({
          x: ((p.x - minX) / w) * 100,
          y: (1 - (p.y - minY) / h) * 100,
        })),
      ]),
    ) as Record<(typeof ROOM_ORDER)[number], { x: number; y: number }[]>;
    let overlaps = 0;
    let covered = 0;
    for (let x = 0; x <= 100; x += 1) {
      for (let y = 0; y <= 100; y += 1) {
        const hits = ROOM_ORDER.filter((year) => pointInHexPercent({ x, y }, pct[year]));
        if (hits.length > 1) overlaps += 1;
        if (hits.length >= 1) covered += 1;
      }
    }
    expect(overlaps).toBe(0);
    expect(covered).toBeGreaterThan(1000);
  });

  it("uses non-overlapping hex silhouettes for still hits (seam probes)", () => {
    const hexes = computeRoomHexPercents(ROOM_WORLD);
    for (const year of ROOM_ORDER) {
      expect(hexes[year].length).toBeGreaterThanOrEqual(3);
      const n = hexes[year].length;
      const centroid = hexes[year].reduce(
        (acc, p) => ({ x: acc.x + p.x / n, y: acc.y + p.y / n }),
        { x: 0, y: 0 },
      );
      expect(yearAtStillPercent(centroid, hexes)).toBe(year);
      expect(pointInHexPercent(centroid, hexes[year])).toBe(true);
    }

    // Shared vertical seam between 2024 (left) and 2026 (right).
    const left = hexes[2024];
    const right = hexes[2026];
    const rightEdge2024 = [...left].sort((a, b) => b.x - a.x).slice(0, 2);
    const leftEdge2026 = [...right].sort((a, b) => a.x - b.x).slice(0, 2);
    const seamMidX =
      (rightEdge2024[0].x + rightEdge2024[1].x + leftEdge2026[0].x + leftEdge2026[1].x) / 4;
    const seamMidY =
      (rightEdge2024[0].y + rightEdge2024[1].y + leftEdge2026[0].y + leftEdge2026[1].y) / 4;
    const delta = 0.55; // ~few CSS px on a ~900px-wide still
    expect(yearAtStillPercent({ x: seamMidX - delta, y: seamMidY }, hexes)).toBe(2024);
    expect(yearAtStillPercent({ x: seamMidX + delta, y: seamMidY }, hexes)).toBe(2026);

    // Slanted seams: binary-search the transition, then probe ±delta along the line.
    const centroid = (year: (typeof ROOM_ORDER)[number]) => {
      const pts = hexes[year];
      const n = pts.length;
      return pts.reduce((a, p) => ({ x: a.x + p.x / n, y: a.y + p.y / n }), { x: 0, y: 0 });
    };
    const c24 = centroid(2024);
    const c25 = centroid(2025);
    const c26 = centroid(2026);
    const seamProbe = (
      aLabel: (typeof ROOM_ORDER)[number],
      a: { x: number; y: number },
      bLabel: (typeof ROOM_ORDER)[number],
      b: { x: number; y: number },
    ) => {
      let lo = 0;
      let hi = 1;
      for (let i = 0; i < 20; i += 1) {
        const t = (lo + hi) / 2;
        const year = yearAtStillPercent(
          { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t },
          hexes,
        );
        if (year === aLabel) lo = t;
        else hi = t;
      }
      const seamT = (lo + hi) / 2;
      const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
      const ux = (b.x - a.x) / len;
      const uy = (b.y - a.y) / len;
      const sx = a.x + ux * len * seamT;
      const sy = a.y + uy * len * seamT;
      expect(yearAtStillPercent({ x: sx - ux * delta, y: sy - uy * delta }, hexes)).toBe(aLabel);
      expect(yearAtStillPercent({ x: sx + ux * delta, y: sy + uy * delta }, hexes)).toBe(bLabel);
    };
    seamProbe(2024, c24, 2025, c25);
    seamProbe(2026, c26, 2025, c25);
  });
});
