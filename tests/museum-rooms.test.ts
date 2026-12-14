import { describe, expect, it } from "vitest";
import {
  paintingsForYear,
  selectionPaintingsForYear,
  paintingLayouts,
} from "@/components/museum/rooms/paintings";
import { MUSEUM_YEAR_HREF, museumYearHref } from "@/components/museum/rooms/museumNav";
import {
  computeRoomHexPercents,
  pointInHexPercent,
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
    // Same screen row for 2024/2026 (iso: x+z constant), 2025 one step south.
    expect(a[0] + a[2]).toBeCloseTo(b[0] + b[2], 5);
    expect(c[0] + c[2]).toBeCloseTo(a[0] + a[2] + 3.2, 5);
    // Horizontally centred under the pair (iso: x−z).
    expect(c[0] - c[2]).toBeCloseTo(0, 5);
    expect((a[0] - a[2] + (b[0] - b[2])) / 2).toBeCloseTo(0, 5);
  });

  it("uses non-overlapping hex silhouettes for still hits (seam probes)", () => {
    const hexes = computeRoomHexPercents(ROOM_WORLD);
    for (const year of ROOM_ORDER) {
      expect(hexes[year]).toHaveLength(6);
      const centroid = hexes[year].reduce(
        (acc, p) => ({ x: acc.x + p.x / 6, y: acc.y + p.y / 6 }),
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

    // Slanted seams 2024↔2025 and 2026↔2025: probe from each room centroid
    // toward the other and stop just shy of the midpoint.
    const c24 = hexes[2024].reduce((a, p) => ({ x: a.x + p.x / 6, y: a.y + p.y / 6 }), { x: 0, y: 0 });
    const c25 = hexes[2025].reduce((a, p) => ({ x: a.x + p.x / 6, y: a.y + p.y / 6 }), { x: 0, y: 0 });
    const c26 = hexes[2026].reduce((a, p) => ({ x: a.x + p.x / 6, y: a.y + p.y / 6 }), { x: 0, y: 0 });
    const toward = (from: { x: number; y: number }, to: { x: number; y: number }, t: number) => ({
      x: from.x + (to.x - from.x) * t,
      y: from.y + (to.y - from.y) * t,
    });
    expect(yearAtStillPercent(toward(c24, c25, 0.42), hexes)).toBe(2024);
    expect(yearAtStillPercent(toward(c25, c24, 0.42), hexes)).toBe(2025);
    expect(yearAtStillPercent(toward(c26, c25, 0.42), hexes)).toBe(2026);
    expect(yearAtStillPercent(toward(c25, c26, 0.42), hexes)).toBe(2025);
  });
});
