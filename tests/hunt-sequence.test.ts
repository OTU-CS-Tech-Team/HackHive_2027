import { describe, expect, it } from 'vitest';
import { advanceCompassStep, COMPASS_SEQUENCE } from '../src/lib/hunt-sequence';

describe('pirate hunt compass sequence', () => {
  it('accepts W, N, S, E in order and completes all four steps', () => {
    const progress = COMPASS_SEQUENCE.reduce(advanceCompassStep, 0);

    expect(progress).toBe(4);
  });

  it('resets progress when any letter is clicked out of order', () => {
    expect(advanceCompassStep(0, 'N')).toBe(0);
    expect(advanceCompassStep(2, 'E')).toBe(0);
  });
});
