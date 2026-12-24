"use client";

import Link from "next/link";
import type { ComponentProps } from "react";
import { HERO_CHAPTER } from "@/components/navbar/chapters";
import { useChapter } from "@/components/navbar/chapterStore";

/** A bar link that marks itself current while its homepage chapter is under the bar. */
export function ChapterLink(props: ComponentProps<typeof Link> & { href: string }) {
  const chapter = useChapter();
  const current = chapter !== null && props.href === (chapter === HERO_CHAPTER ? "/#top" : `/#${chapter}`);
  return <Link {...props} aria-current={current ? "location" : undefined} />;
}
