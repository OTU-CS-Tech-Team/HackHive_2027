// Framing: the present stays whole and in the middle on any shape of screen,
// so narrow ones stand further back.

const FOV = 35;
const HALF = Math.tan((FOV * Math.PI) / 360);
const NEED = { width: 3.7, height: 5.5 };

const cache = new Map<number, ReturnType<typeof frame>>();

function frame(aspect: number) {
  const distance = Math.max(NEED.height / 2 / HALF, NEED.width / 2 / HALF / aspect);
  return {
    fov: FOV,
    eye: [0, 2.7, distance] as const,
    look: 1.45,
    /** How far up it looks once the letter is out: the box slides away below. */
    lift: distance * 0.3,
    halfWidthAt: (z: number) => (distance - z) * HALF * aspect,
  };
}

/** The same object for the same shape, so effects can depend on it. */
export function frameFor(aspect: number) {
  const key = Math.min(4, Math.max(0.3, Math.round((aspect || 1) * 1000) / 1000));
  if (!cache.has(key)) cache.set(key, frame(key));
  return cache.get(key)!;
}
