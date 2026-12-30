import type { MuseumYear } from "./roomThemes";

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
