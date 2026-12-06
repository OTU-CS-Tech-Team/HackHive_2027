import { describe, expect, it } from 'vitest';
import { chapterAt } from '@/components/navbar/chapters';

// Each chapter's mark, as a page offset, in page order. About's mark sits inside the hack,
// well past the top of its section (which overlaps the hero), and before the hero ends.
const MARKS = [
  ['hero', 0],
  ['about', 1100],
  ['sponsors', 4400],
  // A comb divider sits before Judges.
  ['judges', 6600],
  ['faq', 9600],
] as const;

const at = (scroll: number) => chapterAt(MARKS.map(([slug, top]) => ({ slug, top: top - scroll })));

describe('navbar chapter detection', () => {
  it('is the hero at the top of the page', () => {
    expect(at(0)).toBe('hero');
    expect(at(1000)).toBe('hero');
  });

  it('turns to a chapter once its mark reaches the bottom of the bar, give or take the slack', () => {
    expect(at(1033)).toBe('hero');
    expect(at(1034)).toBe('about');
  });

  it('counts a mark that a jump lands a fraction of a pixel past the bar as reached', () => {
    const marks = (judges: number) => [{ slug: 'sponsors', top: -2000 }, { slug: 'judges', top: judges }];
    expect(chapterAt(marks(64.45))).toBe('judges');
    expect(chapterAt(marks(66))).toBe('judges');
    expect(chapterAt(marks(67))).toBe('sponsors');
  });

  it('follows each chapter down the page, keeping the last one over gaps and past the end', () => {
    expect(at(4400)).toBe('sponsors');
    expect(at(6500)).toBe('sponsors');
    expect(at(7000)).toBe('judges');
    expect(at(10000)).toBe('faq');
    expect(at(20000)).toBe('faq');
  });

  it('falls back to the first chapter before any has reached the bar, and to none without marks', () => {
    expect(chapterAt([{ slug: 'hero', top: 300 }, { slug: 'about', top: 900 }])).toBe('hero');
    expect(chapterAt([])).toBeNull();
  });
});
