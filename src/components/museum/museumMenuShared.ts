export type MuseumMenuItem = {
  label: string;
  href: string;
  targetId: string;
  year: "enter" | "2026" | "2025" | "2024";
};

export const MUSEUM_MENU: readonly MuseumMenuItem[] = [
  { label: "Enter Museum", href: "#hackhive-museum", targetId: "hackhive-museum", year: "enter" },
  { label: "HackHive 2026", href: "/hackhive/archive#year-2026", targetId: "year-2026", year: "2026" },
  { label: "HackHive 2025", href: "/hackhive/archive#year-2025", targetId: "year-2025", year: "2025" },
  { label: "HackHive 2024", href: "/hackhive/archive#year-2024", targetId: "year-2024", year: "2024" },
] as const;

export type MuseumMenuConcept = "spotlight" | "tickets" | "hive" | "signpost";

export function resolveMuseumMenuConcept(raw: string | string[] | undefined): MuseumMenuConcept {
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (value === "spotlight" || value === "tickets" || value === "hive") return value;
  return "signpost";
}

export function isModifiedClick(event: {
  metaKey: boolean;
  ctrlKey: boolean;
  shiftKey: boolean;
  altKey: boolean;
  button: number;
}): boolean {
  return (
    event.metaKey
    || event.ctrlKey
    || event.shiftKey
    || event.altKey
    || event.button !== 0
  );
}

export function scrollToMuseumTarget(targetId: string, reducedMotion: boolean) {
  const target = document.getElementById(targetId);
  if (!target) return false;
  const hash = `#${targetId}`;
  if (window.location.hash !== hash) {
    window.history.pushState(null, "", hash);
  }
  target.scrollIntoView({
    behavior: reducedMotion ? "instant" : "smooth",
    block: "start",
  });
  return true;
}
