"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Cormorant_Garamond } from "next/font/google";
import styles from "./MuseumOpening.module.css";

const display = Cormorant_Garamond({
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  variable: "--font-museum-display",
  display: "swap",
});

const MENU = [
  { label: "Enter Museum", href: "#hackhive-museum", targetId: "hackhive-museum" },
  { label: "HackHive 2026", href: "/hackhive/archive#year-2026", targetId: "year-2026" },
  { label: "HackHive 2025", href: "/hackhive/archive#year-2025", targetId: "year-2025" },
  { label: "HackHive 2024", href: "/hackhive/archive#year-2024", targetId: "year-2024" },
] as const;

export default function MuseumOpening() {
  // Poster-first so SSR and hydration match; video mounts only after we know
  // motion is allowed (never loaded under prefers-reduced-motion).
  const [playVideo, setPlayVideo] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);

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

  return (
    <section
      className={`${styles.opening} ${display.variable}`}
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

        <nav className={styles.menu} aria-label="Museum menu">
          {MENU.map((item) => (
            <Link
              key={item.label}
              href={item.href}
              className={styles.plaque}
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
              {item.label}
            </Link>
          ))}
        </nav>
      </div>
    </section>
  );
}
