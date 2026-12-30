import { describe, expect, it, vi } from 'vitest';
import { createTimeline, DROP_AT, FIREWORKS, LETTER, LETTER_TIME, newShow, WAIT, type Show } from '../src/components/decision/show';
import { layoutLines, nameLines } from '../src/components/decision/stage/lettering';
import { frameFor } from '../src/components/decision/stage/frame';
import type { Decision } from '../src/components/decision/letters';

const DECISIONS: Decision[] = ['accepted', 'waitlisted', 'rejected'];

// Runs a decision's opening in small steps, as the page would.
function play(decision: Decision, until: number) {
  const show = newShow();
  const tl = createTimeline(show, { decision });
  const frames: Show[] = [];
  for (let t = 0; t <= until; t += 0.05) {
    tl.time(t, true);
    // Without the bookkeeping GSAP hangs on whatever it animates.
    frames.push({ ...show, _gsap: undefined } as Show);
  }
  tl.kill();
  return frames;
}

describe('decision animation timeline', () => {
  it('looks the same for every decision until the letter is out', () => {
    const [accepted, waitlisted, rejected] = DECISIONS.map((d) => play(d, LETTER));
    expect(waitlisted).toEqual(accepted);
    expect(rejected).toEqual(accepted);
    // And it does get as far as the letter.
    expect(accepted.at(-1)).toMatchObject({ drop: 1, paper: expect.closeTo(1, 2), fireworks: 0 });
  });

  it('sets off fireworks only for accepted hackers', () => {
    const end = LETTER + FIREWORKS + 1;
    expect(play('accepted', end).at(-1)!.fireworks).toBe(FIREWORKS);
    for (const decision of ['waitlisted', 'rejected'] as const) {
      expect(play(decision, end).every((show) => show.fireworks === 0)).toBe(true);
    }
  });

  it('stops to wait for the unwrapping, then goes on to the letter', async () => {
    const [onWait, onLetter] = [vi.fn(), vi.fn()];
    const show = newShow();
    const tl = createTimeline(show, { decision: 'accepted', onWait, onLetter });
    // Played for real: a seek jumps over pauses.
    tl.time(WAIT - 0.1, false).play();
    await vi.waitFor(() => expect(tl.paused()).toBe(true));
    expect(tl.time()).toBeCloseTo(WAIT, 5);
    expect(onWait).toHaveBeenCalledTimes(1);
    expect(onLetter).not.toHaveBeenCalled();
    expect(show).toMatchObject({ waiting: 1, bow: 0, lid: 0 });

    tl.play();
    tl.time(LETTER + LETTER_TIME, false).pause();
    expect(onLetter).toHaveBeenCalledTimes(1);
    expect(show).toMatchObject({ waiting: 0, lid: 1, letter: 1 });
    tl.kill();
  });

  it('lets go of the present partway along the sleigh path', () => {
    expect(DROP_AT).toBeGreaterThan(0.3);
    expect(DROP_AT).toBeLessThan(0.7);
  });
});

describe('fireworks lettering', () => {
  // About right for a heavy sans: 0.65em a character.
  const measure = (text: string) => Array.from(text).length * 0.65;
  const AREAS = [
    { width: 320, height: 150 },
    { width: 390, height: 230 },
    { width: 1280, height: 210 },
    { width: 2560, height: 420 },
  ];
  const NAMES = [null, '', 'Jo', 'Maya', 'Alexandria-Josephine Montgomery', 'Wolfeschlegelsteinhausenbergerdorff', 'María del Carmen Fernández de la Vega'];

  it('keeps CONGRATS and any name inside the sky, without overlap', () => {
    for (const area of AREAS) {
      for (const name of NAMES) {
        const lines = layoutLines(name, area, measure);
        expect(lines[0].text).toBe('CONGRATS');
        lines.forEach((line, i) => {
          expect(line.size).toBeGreaterThan(0);
          expect(measure(line.text) * line.size).toBeLessThanOrEqual(area.width * 0.9 + 0.01);
          expect(line.y - line.size * 0.36).toBeGreaterThanOrEqual(0);
          expect(line.y + line.size * 0.36).toBeLessThanOrEqual(area.height);
          if (i) expect(line.y - lines[i - 1].y).toBeGreaterThanOrEqual((line.size + lines[i - 1].size) * 0.36);
        });
      }
    }
  });

  it('writes only CONGRATS when there is no name', () => {
    expect(nameLines(null)).toEqual([]);
    expect(nameLines('   ')).toEqual([]);
  });

  it('breaks a long name at the space nearest its middle', () => {
    expect(nameLines('Maya')).toEqual(['Maya']);
    expect(nameLines('  Mary   Ann ')).toEqual(['Mary Ann']);
    expect(nameLines('Alexandria-Josephine Montgomery')).toEqual(['Alexandria-Josephine', 'Montgomery']);
    expect(nameLines('María del Carmen Fernández')).toEqual(['María del Carmen', 'Fernández']);
    expect(nameLines('Wolfeschlegelsteinhausenbergerdorff')).toHaveLength(1);
  });
});

describe('framing', () => {
  it('fits the whole present on every shape of screen', () => {
    for (const aspect of [320 / 740, 390 / 844, 1, 16 / 9, 21 / 9]) {
      const { halfWidthAt } = frameFor(aspect);
      // The present is 2 wide, and its near face is 1 closer.
      expect(halfWidthAt(1)).toBeGreaterThan(1.35);
    }
  });
});
