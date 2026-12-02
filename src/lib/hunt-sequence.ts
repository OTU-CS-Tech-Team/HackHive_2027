export const COMPASS_SEQUENCE = ["W", "N", "S", "E"] as const;

export type CompassLetter = (typeof COMPASS_SEQUENCE)[number];

export function advanceCompassStep(step: number, letter: CompassLetter): number {
  return COMPASS_SEQUENCE[step] === letter ? step + 1 : 0;
}
