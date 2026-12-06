"use client";

import { useLayoutEffect } from "react";
import { chapterAt } from "@/components/navbar/chapters";
import { setChapter } from "@/components/navbar/chapterStore";

/**
 * Homepage only: tells the site bar which chapter is under it, as data-chapter on
 * [data-navbar-shell] (NavbarShell.module.css) and through chapterStore for its links and
 * honey tag. A layout effect, so the cleanup runs before the page is hidden: with cacheComponents
 * the homepage stays mounted in <Activity> after you leave, and the bar must not keep the
 * homepage's chapter elsewhere.
 */
export function NavbarChapters() {
  useLayoutEffect(() => {
    const shell = document.querySelector<HTMLElement>("[data-navbar-shell]");
    if (!shell) return;
    let frame = 0;

    const update = () => {
      frame = 0;
      const marks = Array.from(document.querySelectorAll<HTMLElement>("[data-nav-chapter]"), (el) => ({
        slug: el.dataset.navChapter ?? "",
        top: el.getBoundingClientRect().top,
      }));
      const chapter = chapterAt(marks);
      if (chapter) shell.dataset.chapter = chapter;
      else delete shell.dataset.chapter;
      setChapter(chapter);
    };

    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };

    update();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);

    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      delete shell.dataset.chapter;
      setChapter(null);
    };
  }, []);

  return null;
}
