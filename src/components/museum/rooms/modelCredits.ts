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
 *
 * Retried Poly Pizza static GLB URLs and Quaternius/CreativeTrio mirrors;
 * Cloudflare still blocks poly.pizza from this environment. Only the tevy
 * rope barrier GLB ships; remaining shortlisted props stay coded stand-ins.
 */
export const MUSEUM_MODEL_CREDITS: ModelCredit[] = [
  {
    name: "Brass Rope Barrier (LOD1)",
    author: "tevy",
    sourceUrl: "https://tevy.dev/models/brass-rope-barrier",
    licence: "CC0 1.0",
    status: "shipped",
    notes: "Used in 2024 (brass + red) and 2025 (recoloured black). Meshopt-compressed.",
  },
  {
    name: "Trophy",
    author: "CreativeTrio",
    sourceUrl: "https://poly.pizza/m/fLy8KmmD1t",
    licence: "CC0 (Public Domain)",
    status: "coded-fallback",
    notes: "Poly Pizza static CDN still Cloudflare-challenged; coded for 2024.",
  },
  {
    name: "Round Pedestal",
    author: "Quaternius",
    sourceUrl: "https://poly.pizza/m/n8ZvVFcJhl",
    licence: "CC0 (Public Domain)",
    status: "coded-fallback",
    notes: "No reachable itch/GitHub mirror without login; coded pedestal.",
  },
  {
    name: "Chandelier",
    author: "CreativeTrio",
    sourceUrl: "https://poly.pizza/m/RPLTkXHOOM",
    licence: "CC0 (Public Domain)",
    status: "coded-fallback",
    notes: "Coded chandelier with warm-gold shades for 2024.",
  },
  {
    name: "Arch",
    author: "CreativeTrio",
    sourceUrl: "https://poly.pizza/m/UNjhI7hudt",
    licence: "CC0 (Public Domain)",
    status: "coded-fallback",
    notes: "Coded wall arch for 2024.",
  },
  {
    name: "Painting Frame",
    author: "CreativeTrio",
    sourceUrl: "https://poly.pizza/m/Pi6oReAizt",
    licence: "CC0 (Public Domain)",
    status: "coded-fallback",
    notes: "Coded gold / bronze frames for all rooms.",
  },
  {
    name: "Fancy Picture Frame (optional)",
    author: "Sketchfab community",
    sourceUrl: "https://sketchfab.com/3d-models/fancy-picture-frame-b54984abe2394345a81621719bf8bf1a",
    licence: "Check source (skipped)",
    status: "coded-fallback",
    notes: "Skipped — login / credit uncertainty; not shipped.",
  },
  {
    name: "Bust",
    author: "Eric Wilson",
    sourceUrl: "https://poly.pizza/m/eLjY6Zwl4uw",
    licence: "Needs credit (CC-BY on Poly Pizza)",
    status: "coded-fallback",
    notes: "Coded bust for 2025. Credit retained for the intended source.",
  },
  {
    name: "Wall Sconce",
    author: "jrich01",
    sourceUrl: "https://poly.pizza/m/iLXKjr9t4A",
    licence: "Needs credit (CC-BY on Poly Pizza)",
    status: "coded-fallback",
    notes: "Coded sconces for 2025.",
  },
  {
    name: "Wall Banner",
    author: "Quaternius",
    sourceUrl: "https://poly.pizza/m/dQjx8fBjIl",
    licence: "CC0 (Public Domain)",
    status: "coded-fallback",
    notes: "Coded navy banners for 2025.",
  },
  {
    name: "Modular Dungeons Pack (pedestals / columns / banners)",
    author: "Quaternius",
    sourceUrl: "https://poly.pizza/bundle/Modular-Dungeons-Pack-HaFPqhAp3w",
    licence: "CC0 (Public Domain)",
    status: "coded-fallback",
    notes: "Quaternius site links Google Drive (not downloadable here); coded columns / pedestals.",
  },
  {
    name: "Bench (shared)",
    author: "HackHive (coded)",
    sourceUrl: "https://poly.pizza/m/UFhTqUnoUn",
    licence: "n/a — coded stand-in",
    status: "coded-fallback",
    notes: "Intended Poly Pizza bench unavailable; tinted per room in code.",
  },
  {
    name: "Plant (shared)",
    author: "HackHive (coded)",
    sourceUrl: "https://poly.pizza/m/bfLOqIV5uP",
    licence: "n/a — coded stand-in",
    status: "coded-fallback",
    notes: "Intended Poly Pizza plant unavailable; tinted per room in code.",
  },
  {
    name: "Spotlight / track lights / glass case (2026)",
    author: "HackHive (coded)",
    sourceUrl: "https://poly.pizza/m/YohOCmn0hO",
    licence: "n/a — coded stand-in",
    status: "coded-fallback",
    notes: "Modern gallery props built in code for 2026.",
  },
];
