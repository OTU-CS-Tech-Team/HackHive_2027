"use client";

import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import Link from "next/link";
import { Cinzel, Cormorant_Garamond } from "next/font/google";
import styles from "./MuseumOpening.module.css";

const display = Cormorant_Garamond({
  subsets: ["latin"],
  weight: "600",
  variable: "--font-museum-display",
  display: "swap",
});

const plaqueDisplay = Cinzel({
  subsets: ["latin"],
  weight: ["700", "900"],
  variable: "--font-museum-plaque",
  display: "swap",
});

const MENU = [
  {
    label: "Enter Museum",
    href: "#hackhive-museum",
    targetId: "hackhive-museum",
    theme: "enter",
    eyebrow: null,
    headline: "Enter Museum",
  },
  {
    label: "HackHive 2026",
    href: "/hackhive/archive#year-2026",
    targetId: "year-2026",
    theme: "2026",
    eyebrow: "HACKHIVE",
    headline: "2026",
  },
  {
    label: "HackHive 2025",
    href: "/hackhive/archive#year-2025",
    targetId: "year-2025",
    theme: "2025",
    eyebrow: "HACKHIVE",
    headline: "2025",
  },
  {
    label: "HackHive 2024",
    href: "/hackhive/archive#year-2024",
    targetId: "year-2024",
    theme: "2024",
    eyebrow: "HACKHIVE",
    headline: "2024",
  },
] as const;

export default function MuseumOpening() {
  // Poster-first so SSR and hydration match; video mounts only after we know
  // motion is allowed (never loaded under prefers-reduced-motion).
  const [playVideo, setPlayVideo] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  // Game-menu selection: Enter Museum highlighted by default.
  const [activeIndex, setActiveIndex] = useState(0);
  const itemRefs = useRef<Array<HTMLAnchorElement | null>>([]);

  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => {
      const reduce = media.matches;
      setReducedMotion(reduce);
      setPlayVideo(!reduce);
    };
    sync();
    media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }, []);

  const activateItem = (index: number) => {
    setActiveIndex(index);
    itemRefs.current[index]?.focus();
  };

  const onMenuKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const delta = event.key === "ArrowDown" ? 1 : -1;
      const next = (activeIndex + delta + MENU.length) % MENU.length;
      activateItem(next);
      return;
    }

    if (event.key === "Home") {
      event.preventDefault();
      activateItem(0);
      return;
    }

    if (event.key === "End") {
      event.preventDefault();
      activateItem(MENU.length - 1);
    }
  };

  return (
    <section
      className={`${styles.opening} ${display.variable} ${plaqueDisplay.variable}`}
      aria-label="The Hackhive Museum opening"
    >
      <div className={styles.media} aria-hidden="true">
        {playVideo ? (
          <video
            className={styles.video}
            autoPlay
            muted
            loop
            playsInline
            preload="auto"
            poster="/museum/museum-intro-poster.webp"
          >
            <source src="/museum/museum-intro.mp4" type="video/mp4" />
          </video>
        ) : (
          // eslint-disable-next-line @next/next/no-img-element -- static poster; video stays unloaded under reduced motion
          <img
            src="/museum/museum-intro-poster.webp"
            alt=""
            className={styles.poster}
            decoding="async"
          />
        )}
      </div>

      <div className={styles.content}>
        <header className={styles.titleBlock}>
          <h1 className={styles.title}>The Hackhive Museum</h1>
          <p className={styles.tagline}>
            <span className={styles.rule} aria-hidden="true" />
            <span className={styles.taglineText}>WHERE IDEAS ARE MADE</span>
            <span className={styles.rule} aria-hidden="true" />
          </p>
        </header>

        <nav
          className={styles.menu}
          aria-label="Museum menu"
          onKeyDown={onMenuKeyDown}
        >
          <span className={styles.post} aria-hidden="true" />
          {MENU.map((item, index) => {
            const isActive = index === activeIndex;
            const isEnter = item.theme === "enter";
            return (
              <Link
                key={item.label}
                href={item.href}
                ref={(node) => {
                  itemRefs.current[index] = node;
                }}
                className={[
                  styles.plaque,
                  styles[`theme_${item.theme}`],
                  isEnter ? styles.plaqueLead : "",
                  isActive ? styles.plaqueActive : "",
                ].filter(Boolean).join(" ")}
                aria-label={item.label}
                tabIndex={isActive ? 0 : -1}
                aria-current={isActive ? "true" : undefined}
                onMouseEnter={() => setActiveIndex(index)}
                onFocus={() => setActiveIndex(index)}
                onClick={(event) => {
                  // Let Cmd/Ctrl/Shift/Alt or non-primary clicks use the browser default
                  // (new tab/window). Only plain left-clicks get the in-page smooth scroll.
                  if (
                    event.metaKey
                    || event.ctrlKey
                    || event.shiftKey
                    || event.altKey
                    || event.button !== 0
                  ) {
                    return;
                  }
                  const target = document.getElementById(item.targetId);
                  if (!target) return;
                  event.preventDefault();
                  const hash = `#${item.targetId}`;
                  if (window.location.hash !== hash) {
                    window.history.pushState(null, "", hash);
                  }
                  target.scrollIntoView({
                    behavior: reducedMotion ? "instant" : "smooth",
                    block: "start",
                  });
                }}
              >
                <span className={styles.bracket} aria-hidden="true">
                  <span className={styles.rivet} />
                  <span className={styles.rivet} />
                </span>
                <span className={styles.plaqueFace}>
                  <span className={styles.plaquePanel}>
                    <span className={styles.plaqueCopy}>
                      {item.eyebrow ? (
                        <span className={styles.plaqueEyebrow} aria-hidden="true">
                          {item.eyebrow}
                        </span>
                      ) : null}
                      <span className={styles.plaqueHeadline} aria-hidden="true">
                        {item.headline}
                      </span>
                    </span>
                  </span>
                </span>
              </Link>
            );
          })}
        </nav>
      </div>
    </section>
  );
}
