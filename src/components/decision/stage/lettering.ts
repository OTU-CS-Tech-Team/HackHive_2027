// Turning words into places for sparks to fly to. Layout is plain arithmetic
// (tested); sampling needs a canvas.

export type Line = {
  text: string;
  /** Font size in px. */
  size: number;
  /** Middle of the line, px down from the top of the area. */
  y: number;
};

const LONG_NAME = 14;

/** A long name goes on two lines, broken at the space nearest the middle. */
export function nameLines(name: string | null): string[] {
  const clean = (name ?? "").replace(/\s+/g, " ").trim();
  if (!clean) return [];
  if (Array.from(clean).length <= LONG_NAME || !clean.includes(" ")) return [clean];
  const middle = clean.length / 2;
  let best = clean.indexOf(" ");
  for (let i = best; i !== -1; i = clean.indexOf(" ", i + 1)) if (Math.abs(i - middle) < Math.abs(best - middle)) best = i;
  return [clean.slice(0, best), clean.slice(best + 1)];
}

/**
 * Fits CONGRATS and the name under it into an area, as big as they'll go.
 * `measure` gives a text's width at a font size of 1.
 */
export function layoutLines(name: string | null, area: { width: number; height: number }, measure: (text: string) => number): Line[] {
  const names = nameLines(name);
  const wide = area.width * 0.9;
  const headline = Math.min(wide / measure("CONGRATS"), area.height * (names.length > 1 ? 0.42 : 0.56), 190);
  const nameSize = names.length ? Math.min(...names.map((text) => wide / measure(text)), headline * 0.78, (area.height * 0.42) / names.length) : 0;

  // Capitals stand about 0.72 of the font size; descenders need a little more.
  const gap = headline * 0.24;
  const total = headline * 0.72 + (names.length ? gap + names.length * nameSize : 0);
  let y = (area.height - total) / 2 + headline * 0.36;
  const lines: Line[] = [{ text: "CONGRATS", size: headline, y }];
  y += headline * 0.36 + gap + nameSize * 0.45;
  for (const text of names) {
    lines.push({ text, size: nameSize, y });
    y += nameSize;
  }
  return lines;
}

const EM = 160;

const fontAt = (family: string, px: number) => `800 ${px}px ${family}`;

export function measurer(family: string) {
  const ctx = document.createElement("canvas").getContext("2d")!;
  ctx.font = fontAt(family, 100);
  return (text: string) => Math.max(0.1, ctx.measureText(text).width / 100);
}

export type Spots = {
  /** x, y pairs in ems from the middle of the line, y up. */
  at: Float32Array;
  /** Which burst each spot belongs to. */
  burst: Uint8Array;
  /** The middle of each burst, in ems. */
  centers: number[];
};

/** Evenly scattered spots inside the text, about `budget` of them. */
export function sampleText(text: string, family: string, budget: number, bursts: number, random: () => number): Spots {
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  ctx.font = fontAt(family, EM);
  const width = Math.ceil(ctx.measureText(text).width);
  canvas.width = width + EM;
  canvas.height = EM * 2;
  ctx.font = fontAt(family, EM);
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = "#fff";
  // Baseline placed so the middle of the capitals is the middle of the canvas.
  ctx.fillText(text, EM / 2, EM + EM * 0.36);
  const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const inside = (x: number, y: number) => data[(Math.floor(y) * canvas.width + Math.floor(x)) * 4 + 3] > 110;

  let area = 0;
  for (let y = 0; y < canvas.height; y += 2) for (let x = 0; x < canvas.width; x += 2) if (inside(x, y)) area += 4;
  const step = Math.max(2, Math.sqrt(area / budget));

  const at: number[] = [];
  const burst: number[] = [];
  const centers = Array.from({ length: bursts }, (_, i) => ((i + 0.5) / bursts - 0.5) * (width / EM));
  for (let row = 0, y = 0; y < canvas.height; y += step * 0.88, row++) {
    for (let x = row % 2 ? step / 2 : 0; x < canvas.width; x += step) {
      const px = x + (random() - 0.5) * step * 0.3;
      const py = y + (random() - 0.5) * step * 0.3;
      if (px < 0 || py < 0 || px >= canvas.width || py >= canvas.height || !inside(px, py)) continue;
      at.push((px - EM / 2 - width / 2) / EM, (EM - py) / EM);
      burst.push(Math.min(bursts - 1, Math.max(0, Math.floor(((px - EM / 2) / width) * bursts))));
    }
  }
  return { at: new Float32Array(at), burst: new Uint8Array(burst), centers };
}
