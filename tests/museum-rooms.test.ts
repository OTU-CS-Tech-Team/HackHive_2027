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
import {
  ROOM_CUBE,
  ROOM_HEX_PITCH,
  ROOM_LAYOUT,
  ROOM_ORDER,
  ROOM_THEMES,
  ROOM_WORLD,
} from "@/components/museum/rooms/roomThemes";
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
  it("maps years to the reviewed looks ordered newest to oldest", () => {
    expect(ROOM_THEMES[2024].style).toBe("grand");
    expect(ROOM_THEMES[2025].style).toBe("classic");
    expect(ROOM_THEMES[2026].style).toBe("modern");
    expect(ROOM_THEMES[2026].slot).toBe("topLeft");
    expect(ROOM_THEMES[2025].slot).toBe("topRight");
    expect(ROOM_THEMES[2024].slot).toBe("bottom");
    expect(ROOM_ORDER).toEqual([2026, 2025, 2024]);
  });

  it("builds a year banner plus classical artworks for the selection walls", () => {
    const paintings = selectionPaintingsForYear(sample, 2024);
    expect(paintings[0]).toMatchObject({ kind: "banner", title: "2024 HackHive" });
    expect(paintings.filter((p) => p.kind === "artwork")).toHaveLength(2);
    expect(paintings.filter((p) => p.kind === "project")).toHaveLength(0);
    expect(paintingsForYear(sample, 2024)).toEqual(paintings);
  });

  it("hangs year-specific classical works on each room", () => {
    expect(selectionPaintingsForYear(sample, 2025).map((p) => p.id)).toEqual([
      "banner-2025",
      "pearl-earring",
      "rembrandt-self",
    ]);
    expect(selectionPaintingsForYear(sample, 2026).map((p) => p.id)).toEqual([
      "banner-2026",
      "starry-night",
      "great-wave",
    ]);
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
    const a = ROOM_WORLD[2026].position;
    const b = ROOM_WORLD[2025].position;
    const c = ROOM_WORLD[2024].position;
    const P = ROOM_HEX_PITCH;
    expect(P).toBe(ROOM_CUBE);
    // Same screen row for 2026/2025 (iso: x+z constant); 2024 one honeycomb step south.
    expect(a[0] + a[2]).toBeCloseTo(b[0] + b[2], 5);
    expect(c[0] + c[2]).toBeCloseTo(a[0] + a[2] + P, 5);
    // Horizontally centred under the shared edge (iso: x−z = 0).
    expect(c[0] - c[2]).toBeCloseTo(0, 5);
    expect((a[0] - a[2] + (b[0] - b[2])) / 2).toBeCloseTo(0, 5);
    // Equal view-depth — no room in front of another (2024 sunk by P).
    expect(a[0] + a[1] + a[2]).toBeCloseTo(b[0] + b[1] + b[2], 5);
    expect(c[0] + c[1] + c[2]).toBeCloseTo(a[0] + a[1] + a[2], 5);
    expect(c[1]).toBeCloseTo(-P, 5);
    // Screen-space honeycomb: Δsx = hex width; 2024 at half-width.
    const hexW = 2 * P;
    const c26 = projectIsoXYZ(a[0], a[1], a[2]);
    const c25 = projectIsoXYZ(b[0], b[1], b[2]);
    const c24 = projectIsoXYZ(c[0], c[1], c[2]);
    expect(c25.x - c26.x).toBeCloseTo(hexW, 5);
    expect(c24.x).toBeCloseTo((c26.x + c25.x) / 2, 5);
    expect(c26.y - c24.y).toBeCloseTo(P * (1 + Math.SQRT2), 5);
  });

  it("keeps raw room silhouette hexes touching without interior overlap", () => {
    // Flush equal-depth honeycomb: silhouettes share edges, no interior overlap.
    const polys = Object.fromEntries(
      ROOM_ORDER.map((year) => {
        const [ox, oy, oz] = ROOM_WORLD[year].position;
        const pts = isoCubeHexCornerTuples(ROOM_CUBE).map(([x, y, z]) =>
          projectIsoXYZ(x + ox, y + oy, z + oz),
        );
        return [year, pts];
      }),
    ) as Record<(typeof ROOM_ORDER)[number], { x: number; y: number }[]>;
    // 2026 right edge x === 2025 left edge x (same vertical seam).
    const maxX26 = Math.max(...polys[2026].map((p) => p.x));
    const minX25 = Math.min(...polys[2025].map((p) => p.x));
    expect(maxX26).toBeCloseTo(minX25, 5);
    expect(maxX26).toBeCloseTo(0, 5);
    // 2024 top vertex meets the bottom of that shared edge.
    const top24 = polys[2024].reduce((best, p) => (p.y > best.y ? p : best));
    expect(top24.x).toBeCloseTo(0, 5);
    expect(top24.y).toBeCloseTo(0, 5);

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

  it("keeps resting hex hit planes independent of hover lift offset", () => {
    // Hover lift moves the painted room +0.2 in world Y. Hit testing must stay on the
    // resting Voronoi silhouettes so bottom-edge cursor entry cannot oscillate.
    const lift = 0.2;
    const resting = ROOM_ORDER.map((year) => {
      const [ox, oy, oz] = ROOM_WORLD[year].position;
      return projectIsoXYZ(ox, oy + ROOM_CUBE / 2, oz);
    });
    const lifted = ROOM_ORDER.map((year) => {
      const [ox, oy, oz] = ROOM_WORLD[year].position;
      return projectIsoXYZ(ox, oy + lift + ROOM_CUBE / 2, oz);
    });
    // Lift shifts iso Y (by √2 * lift) but room identity at resting centers must be unchanged.
    for (let i = 0; i < ROOM_ORDER.length; i += 1) {
      expect(lifted[i].y - resting[i].y).toBeCloseTo(lift * Math.SQRT2, 5);
      expect(lifted[i].x).toBeCloseTo(resting[i].x, 5);
    }
    const hexes = computeRoomHexPercents(ROOM_WORLD);
    for (const year of ROOM_ORDER) {
      const pts = hexes[year];
      const n = pts.length;
      const centroid = pts.reduce((a, p) => ({ x: a.x + p.x / n, y: a.y + p.y / n }), { x: 0, y: 0 });
      expect(yearAtStillPercent(centroid, hexes)).toBe(year);
    }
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

    // Seam probes: walk centroid→centroid across flush shared edges.
    const delta = 0.55;
    const centroid = (year: (typeof ROOM_ORDER)[number]) => {
      const pts = hexes[year];
      const n = pts.length;
      return pts.reduce((a, p) => ({ x: a.x + p.x / n, y: a.y + p.y / n }), { x: 0, y: 0 });
    };
    const c24 = centroid(2024);
    const c25 = centroid(2025);
    const c26 = centroid(2026);
    // Newest-to-oldest cell placement: 2026 top-left, 2025 top-right, 2024 bottom.
    expect(c26.x).toBeLessThan(50);
    expect(c26.y).toBeLessThan(50);
    expect(c25.x).toBeGreaterThan(50);
    expect(c25.y).toBeLessThan(50);
    expect(c24.x).toBeCloseTo(50, 1);
    expect(c24.y).toBeGreaterThan(50);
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
    seamProbe(2024, c24, 2026, c26);
    seamProbe(2024, c24, 2025, c25);
    seamProbe(2026, c26, 2025, c25);
  });
});
