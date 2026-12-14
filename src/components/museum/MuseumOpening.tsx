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
  { label: "Hackhive 2024", href: "/hackhive/archive#year-2024", targetId: "year-2024" },
] as const;

export default function MuseumOpening() {
  const [reducedMotion, setReducedMotion] = useState(false);

  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReducedMotion(media.matches);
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
        {reducedMotion ? (
          // eslint-disable-next-line @next/next/no-img-element -- static poster for reduced motion; not a content image
          <img
            src="/museum/museum-intro-poster.webp"
            alt=""
            className={styles.poster}
            decoding="async"
          />
        ) : (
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
        )}
        <div className={styles.vignette} />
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
