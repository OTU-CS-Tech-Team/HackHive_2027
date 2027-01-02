export const MAX_TAGS = 10;
export const MAX_TAG_LENGTH = 32;

export type TagResult = { tags: string[]; duplicates: string[]; tooLong: number; overflow: number };

/** Adds typed or pasted text to a tag list, splitting on commas and new lines. */
export function addTags(current: string[], text: string): TagResult {
  const result: TagResult = { tags: [...current], duplicates: [], tooLong: 0, overflow: 0 };
  for (const part of text.split(/[,\r\n]+/)) {
    const tag = part.trim();
    if (!tag) continue;
    const existing = result.tags.find(item => item.toLowerCase() === tag.toLowerCase());
    if (existing) result.duplicates.push(existing);
    else if (tag.length > MAX_TAG_LENGTH) result.tooLong++;
    else if (result.tags.length >= MAX_TAGS) result.overflow++;
    else result.tags.push(tag);
  }
  return result;
}

/** Explains anything that was left out, or null when everything was added. */
export function tagProblem({ duplicates, tooLong, overflow }: TagResult, noun: string): string | null {
  const problems: string[] = [];
  if (duplicates.length) problems.push(`${[...new Set(duplicates)].join(', ')} ${new Set(duplicates).size > 1 ? 'are' : 'is'} already added.`);
  if (tooLong) problems.push(`Skipped ${tooLong} ${noun}${tooLong > 1 ? 's' : ''} over ${MAX_TAG_LENGTH} characters.`);
  if (overflow) problems.push(`Skipped ${overflow}. You can add up to ${MAX_TAGS}.`);
  return problems.join(' ') || null;
}
