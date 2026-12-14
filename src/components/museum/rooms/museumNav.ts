import type { MuseumYear } from "./roomThemes";
import { ROOM_ORDER } from "./roomThemes";

/**
 * Deep links for the three-room cubes and Jiwoo’s opening menu.
 * Year routes are owned by a separate PR — do not create them here.
 */
export const MUSEUM_YEAR_HREF: Record<MuseumYear, string> = {
  2024: "/hackhive/archive/2024",
  2025: "/hackhive/archive/2025",
  2026: "/hackhive/archive/2026",
};

export function museumYearHref(year: MuseumYear): string {
  return MUSEUM_YEAR_HREF[year];
}

export function parseMuseumYear(value: string | null | undefined): MuseumYear | null {
  if (!value) return null;
  const year = Number(value);
  return (ROOM_ORDER as number[]).includes(year) ? (year as MuseumYear) : null;
}
