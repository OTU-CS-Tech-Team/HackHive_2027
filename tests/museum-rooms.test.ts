import { describe, expect, it } from "vitest";
import {
  paintingsForYear,
  selectionPaintingsForYear,
  paintingLayouts,
} from "@/components/museum/rooms/paintings";
import { MUSEUM_YEAR_HREF, museumProjectHref, parseMuseumYear } from "@/components/museum/rooms/museumNav";
import { ROOM_ORDER, ROOM_THEMES } from "@/components/museum/rooms/roomThemes";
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
      { id: "e", title: "Echo", description: "E", year: 2024 },
      { id: "f", title: "Foxtrot", description: "F", year: 2024 },
    ],
  },
  {
    year: 2025,
    title: "2025 HackHive Winners",
    projects: [{ id: "g", title: "Golf", description: "G", year: 2025, award: "First" }],
  },
  {
    year: 2026,
    title: "2026 HackHive Winners",
    projects: Array.from({ length: 9 }, (_, i) => ({
      id: `p${i}`,
      title: `Project ${i}`,
      description: "D",
      year: 2026,
    })),
  },
];

describe("museum room helpers", () => {
  it("maps years to the reviewed Figma looks", () => {
    expect(ROOM_THEMES[2024].style).toBe("grand");
    expect(ROOM_THEMES[2025].style).toBe("classic");
    expect(ROOM_THEMES[2026].style).toBe("modern");
    expect(ROOM_ORDER).toEqual([2024, 2026, 2025]);
  });

  it("hangs every project for a year plus a banner", () => {
    const paintings = paintingsForYear(sample, 2024);
    expect(paintings[0]).toMatchObject({ kind: "banner", title: "2024 HackHive" });
    expect(paintings.filter((p) => p.kind === "project")).toHaveLength(6);
    expect(paintingsForYear(sample, 2026).filter((p) => p.kind === "project")).toHaveLength(9);
  });

  it("keeps the selection screen lighter", () => {
    const paintings = selectionPaintingsForYear(sample, 2024);
    expect(paintings[0]?.kind).toBe("banner");
    expect(paintings.filter((p) => p.kind === "project").length).toBeLessThanOrEqual(3);
  });

  it("lays out slots for many paintings", () => {
    expect(paintingLayouts(ROOM_THEMES[2026], 10)).toHaveLength(10);
  });

  it("exposes shareable year deep links", () => {
    expect(MUSEUM_YEAR_HREF[2024]).toBe("/hackhive/archive?year=2024");
    expect(MUSEUM_YEAR_HREF[2025]).toBe("/hackhive/archive?year=2025");
    expect(MUSEUM_YEAR_HREF[2026]).toBe("/hackhive/archive?year=2026");
    expect(museumProjectHref(2024, "a")).toBe("/hackhive/archive?year=2024&project=a");
    expect(parseMuseumYear("2025")).toBe(2025);
    expect(parseMuseumYear("1999")).toBeNull();
  });
});
