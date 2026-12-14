export type ModelCredit = {
  name: string;
  author: string;
  sourceUrl: string;
  licence: string;
  /** How the asset appears in this build. */
  status: "shipped" | "coded-fallback";
  notes?: string;
};

/**
 * Provenance for museum room props.
 * Sources: public/museum/rooms/SOURCES.md (Poly Pizza download 2026-12-14).
 * `frame-2026-alt` (Jarlan Perez, CC-BY) was inspected and dropped — unused duplicate of frame-2026.
 */
export const MUSEUM_MODEL_CREDITS: ModelCredit[] = [
  {
    name: "Brass Rope Barrier (LOD1)",
    author: "tevy",
    sourceUrl: "https://tevy.dev/models/brass-rope-barrier",
    licence: "CC0 1.0",
    status: "shipped",
    notes: "2024 brass + 2025 recoloured black. Meshopt; textures stripped (tinted in code).",
  },
  {
    name: "Trophy",
    author: "CreativeTrio",
    sourceUrl: "https://poly.pizza/m/fLy8KmmD1t",
    licence: "CC0 (Public Domain)",
    status: "shipped",
    notes: "2024. Meshopt-compressed.",
  },
  {
    name: "Round Pedestal",
    author: "Quaternius",
    sourceUrl: "https://poly.pizza/m/n8ZvVFcJhl",
    licence: "CC0 (Public Domain)",
    status: "shipped",
    notes: "2024 trophy/bust bases + corner accents.",
  },
  {
    name: "Chandelier",
    author: "CreativeTrio",
    sourceUrl: "https://poly.pizza/m/RPLTkXHOOM",
    licence: "CC0 (Public Domain)",
    status: "shipped",
    notes: "2024. Shades recoloured warm gold.",
  },
  {
    name: "Arch",
    author: "CreativeTrio",
    sourceUrl: "https://poly.pizza/m/UNjhI7hudt",
    licence: "CC0 (Public Domain)",
    status: "shipped",
    notes: "2024. Scaled up from tiny source units; recoloured gold.",
  },
  {
    name: "Painting Frame (2024/2025)",
    author: "CreativeTrio",
    sourceUrl: "https://poly.pizza/m/Pi6oReAizt",
    licence: "CC0 (Public Domain)",
    status: "shipped",
    notes: "Recoloured gold for grand + classic rooms.",
  },
  {
    name: "Bust",
    author: "Eric Wilson",
    sourceUrl: "https://poly.pizza/m/eLjY6Zwl4uw",
    licence: "CC-BY (credit required)",
    status: "shipped",
    notes: "2025. Listed in Credits UI.",
  },
  {
    name: "Wall Sconce",
    author: "jrich01",
    sourceUrl: "https://poly.pizza/m/iLXKjr9t4A",
    licence: "CC-BY (credit required)",
    status: "shipped",
    notes: "2025. Listed in Credits UI.",
  },
  {
    name: "Wall Banner",
    author: "Quaternius",
    sourceUrl: "https://poly.pizza/m/dQjx8fBjIl",
    licence: "CC0 (Public Domain)",
    status: "shipped",
    notes: "2025. Recoloured navy.",
  },
  {
    name: "Bench",
    author: "Kay Lousberg",
    sourceUrl: "https://poly.pizza/m/UFhTqUnoUn",
    licence: "CC0 (Public Domain)",
    status: "shipped",
    notes: "Shared; tinted per room. bench-2 unused (kept bench-1).",
  },
  {
    name: "Plants",
    author: "Quaternius",
    sourceUrl: "https://poly.pizza/m/bfLOqIV5uP",
    licence: "CC0 (Public Domain)",
    status: "shipped",
    notes: "plant-1/2/3; tinted pot/foliage per room.",
  },
  {
    name: "Picture Frame (2026)",
    author: "Jarlan Perez",
    sourceUrl: "https://poly.pizza/m/fkiGH6q72Qz",
    licence: "CC-BY (credit required)",
    status: "shipped",
    notes: "Thin frame recoloured bronze. Listed in Credits UI.",
  },
  {
    name: "Spotlight (2026)",
    author: "iPoly3D",
    sourceUrl: "https://poly.pizza/m/YohOCmn0hO",
    licence: "CC0 (Public Domain)",
    status: "shipped",
    notes: "Track lights for modern gallery.",
  },
  {
    name: "Glass cases + neon light strips (2026)",
    author: "HackHive (coded)",
    sourceUrl: "https://poly.pizza/m/YohOCmn0hO",
    licence: "n/a — coded stand-in",
    status: "coded-fallback",
    notes: "Sketchfab vitrines/ceiling spots need login — kept coded as requested.",
  },
];
