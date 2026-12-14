import type { MuseumYear } from "./roomThemes";
import { ROOM_ORDER } from "./roomThemes";

/** Deep links for the opening menu and shareable year / painting views. */
export const MUSEUM_YEAR_HREF: Record<MuseumYear, string> = {
  2024: "/hackhive/archive?year=2024",
  2025: "/hackhive/archive?year=2025",
  2026: "/hackhive/archive?year=2026",
};

export function museumYearHref(year: MuseumYear): string {
  return MUSEUM_YEAR_HREF[year];
}

export function museumProjectHref(year: MuseumYear, projectId: string): string {
  return `/hackhive/archive?year=${year}&project=${encodeURIComponent(projectId)}`;
}

export function museumSelectionHref(): string {
  return "/hackhive/archive";
}

export function parseMuseumYear(value: string | null | undefined): MuseumYear | null {
  if (!value) return null;
  const year = Number(value);
  return (ROOM_ORDER as number[]).includes(year) ? (year as MuseumYear) : null;
}
