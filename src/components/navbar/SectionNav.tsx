"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useId, useLayoutEffect, useRef, type ReactNode } from "react";
import { ChapterLink } from "@/components/navbar/ChapterParts";
import { useChapter } from "@/components/navbar/chapterStore";
import { links } from "@/components/navbar/links";
import styles from "./SectionNav.module.css";

/**
 * The bar's section links: children, the plain centred links. The homepage adds the honey tag,
 * which takes over from the plain links once the meadow is behind you (NavbarShell.module.css).
 * Decided by pathname rather than CSS so the server render is already right, and so the
 * homepage, kept mounted in <Activity> after you leave it, can't leave its tag on other pages.
 */
export function SectionNav({ isSignedIn, children }: { isSignedIn: boolean; children: ReactNode }) {
  if (usePathname() !== "/") return children;
  return (
    <>
      {children}
      <HoneyTag isSignedIn={isSignedIn} />
    </>
  );
}

/** The logo at the head of the plain links. Not on the dashboard, whose own logo sits at the left. */
export function PlainNavLogo() {
  if (usePathname().startsWith("/dashboard")) return null;
  return (
    <Link
      href="/#top"
      aria-label="HackHive home"
      className="-my-2 flex shrink-0 items-center rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hive-ink"
    >
      <Image src="/Images/HackhiveLogo.png" alt="" width={44} height={44} className="block h-11 w-11 max-w-none" />
    </Link>
  );
}

function HoneyTag({ isSignedIn }: { isSignedIn: boolean }) {
  const chapter = useChapter();
  const navRef = useRef<HTMLElement>(null);
  const dripRef = useRef<HTMLSpanElement>(null);
  const hexes = useId();

  // The long drip slides under the current chapter's link: one element, moved by transform, so
  // the change of chapter animates. A ResizeObserver on the tag re-measures whenever its links
  // move: fonts loading, the signed-in Dashboard link, the tag being shown at its breakpoint.
  useLayoutEffect(() => {
    const nav = navRef.current;
    const drip = dripRef.current;
    if (!nav || !drip) return;

    const place = () => {
      if (!nav.offsetWidth) return; // hidden below the breakpoint: nothing to measure
      const link = nav.querySelector<HTMLElement>('[aria-current="location"]');
      if (!link) {
        delete drip.dataset.placed;
        return;
      }
      drip.style.transform = `translateX(${link.offsetLeft + link.offsetWidth / 2}px)`;
      // The first placement jumps there: flush it before turning the slide on.
      if (drip.dataset.placed === undefined) {
        drip.getBoundingClientRect();
        drip.dataset.placed = "";
      }
    };

    place();
    const observer = new ResizeObserver(place);
    observer.observe(nav);
    return () => observer.disconnect();
  }, [chapter]);

  return (
    <div className={styles.tag} data-honey-tag="" data-signed-in={isSignedIn || undefined}>
      <nav ref={navRef} aria-label="Page sections" className={styles.nav}>
        <span className={styles.skin} aria-hidden="true">
          <svg className={styles.hexes}>
            <defs>
              <pattern id={hexes} width="21" height="36" patternUnits="userSpaceOnUse">
                <path
                  d="M10.5 0l10.5 6v12l-10.5 6L0 18V6zM10.5 24v12"
                  fill="none"
                  stroke="#a8680a"
                  strokeOpacity="0.2"
                  strokeWidth="1"
                />
              </pattern>
            </defs>
            <rect width="100%" height="100%" fill={`url(#${hexes})`} />
          </svg>
        </span>
        <Link href="/#top" aria-label="HackHive home" className={`${styles.link} ${styles.logo}`}>
          <Image src="/Images/HackhiveLogo.png" alt="" width={52} height={52} />
        </Link>
        {links.map((link) => (
          <ChapterLink key={link.href} href={link.href} className={styles.link}>
            <span className={styles.cell}>{link.label}</span>
          </ChapterLink>
        ))}
        {isSignedIn && (
          <Link href="/dashboard?tab=schedule" className={styles.link}>
            <span className={styles.cell}>Dashboard</span>
          </Link>
        )}
        <span className={`${styles.drip} ${styles.dripLeft}`} aria-hidden="true" />
        <span className={`${styles.drip} ${styles.dripRight}`} aria-hidden="true" />
        <span ref={dripRef} className={`${styles.drip} ${styles.dripCurrent}`} aria-hidden="true" />
      </nav>
    </div>
  );
}
