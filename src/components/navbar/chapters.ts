/** Bottom edge of the fixed site bar (h-16): the chapter is whatever sits under it. */
export const CHAPTER_LINE = 64;

/** The homepage's first chapter: the meadow, the one light chapter under the bar. */
export const HERO_CHAPTER = "hero";

export type ChapterMark = { slug: string; top: number };

/**
 * Which chapter is under the bar, from the viewport top of each [data-nav-chapter] mark, in page
 * order: the last one to have reached the line. So over a gap between chapters (a comb divider,
 * the footer) the previous chapter stays. Before any has reached it, the first.
 */
export function chapterAt(marks: readonly ChapterMark[], line = CHAPTER_LINE): string | null {
  const reached = marks.filter((mark) => mark.top <= line);
  return reached.at(-1)?.slug ?? marks[0]?.slug ?? null;
}
