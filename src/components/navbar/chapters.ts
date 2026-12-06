/** Bottom edge of the fixed site bar (h-16): the chapter is whatever sits under it. */
export const CHAPTER_LINE = 64;

/** The homepage's first chapter: the meadow, the one light chapter under the bar. */
export const HERO_CHAPTER = "hero";

/**
 * How far below the line a mark still counts as reached. Jumping to a section lands its mark a
 * fraction of a pixel past the line on some screens (64.45px), which would leave the previous
 * chapter lit.
 */
export const CHAPTER_SLACK = 2;

export type ChapterMark = { slug: string; top: number };

/**
 * Which chapter is under the bar, from the viewport top of each [data-nav-chapter] mark, in page
 * order: the last one to have reached the line (within CHAPTER_SLACK). So over a gap between
 * chapters (a comb divider, the footer) the previous chapter stays. Before any has reached it,
 * the first.
 */
export function chapterAt(marks: readonly ChapterMark[], line = CHAPTER_LINE): string | null {
  const reached = marks.filter((mark) => mark.top <= line + CHAPTER_SLACK);
  return reached.at(-1)?.slug ?? marks[0]?.slug ?? null;
}
