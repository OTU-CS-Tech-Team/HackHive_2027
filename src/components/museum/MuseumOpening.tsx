"use client";

import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import Link from "next/link";
import { Cormorant_Garamond } from "next/font/google";
import AdmissionTicketsMenu from "./AdmissionTicketsMenu";
import ExhibitSpotlightMenu from "./ExhibitSpotlightMenu";
import HoneycombHiveMenu from "./HoneycombHiveMenu";
import {
  MUSEUM_MENU,
  isModifiedClick,
  resolveMuseumMenuConcept,
  scrollToMuseumTarget,
  type MuseumMenuConcept,
} from "./museumMenuShared";
import styles from "./MuseumOpening.module.css";

const display = Cormorant_Garamond({
  subsets: ["latin"],
  weight: ["600", "700"],
  variable: "--font-museum-display",
  display: "swap",
});

type Props = {
  menuConcept?: string | string[];
};

export default function MuseumOpening({ menuConcept }: Props) {
  // Poster-first so SSR and hydration match; video mounts only after we know
  // motion is allowed (never loaded under prefers-reduced-motion).
  const [playVideo, setPlayVideo] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  // Game-menu selection: Enter Museum highlighted by default.
  const [activeIndex, setActiveIndex] = useState(0);
  const itemRefs = useRef<Array<HTMLAnchorElement | null>>([]);
  const concept: MuseumMenuConcept = resolveMuseumMenuConcept(menuConcept);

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
      activateItem((activeIndex + delta + MUSEUM_MENU.length) % MUSEUM_MENU.length);
      return;
    }

    if (event.key === "Home") {
      event.preventDefault();
      activateItem(0);
      return;
    }

    if (event.key === "End") {
      event.preventDefault();
      activateItem(MUSEUM_MENU.length - 1);
    }
  };

  return (
    <section
      className={`${styles.opening} ${display.variable}`}
      aria-label="The Hackhive Museum opening"
      data-menu-concept={concept}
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

        {(() => {
          switch (concept) {
            case "spotlight":
              return <ExhibitSpotlightMenu reducedMotion={reducedMotion} />;
            case "tickets":
              return <AdmissionTicketsMenu reducedMotion={reducedMotion} />;
            case "hive":
              return <HoneycombHiveMenu reducedMotion={reducedMotion} />;
            case "signpost":
              return (
                <nav
                  className={styles.menu}
                  aria-label="Museum menu"
                  onKeyDown={onMenuKeyDown}
                >
                  <span className={styles.post} aria-hidden="true" />
                  {MUSEUM_MENU.map((item, index) => {
                    const isActive = index === activeIndex;
                    return (
                      <Link
                        key={item.label}
                        href={item.href}
                        ref={(node) => {
                          itemRefs.current[index] = node;
                        }}
                        className={`${styles.plaque}${isActive ? ` ${styles.plaqueActive}` : ""}`}
                        tabIndex={isActive ? 0 : -1}
                        aria-current={isActive ? "true" : undefined}
                        onMouseEnter={() => setActiveIndex(index)}
                        onFocus={() => setActiveIndex(index)}
                        onClick={(event) => {
                          if (isModifiedClick(event)) return;
                          if (!scrollToMuseumTarget(item.targetId, reducedMotion)) return;
                          event.preventDefault();
                        }}
                      >
                        <span className={styles.bracket} aria-hidden="true">
                          <span className={styles.rivet} />
                          <span className={styles.rivet} />
                        </span>
                        <span className={styles.plaqueFace}>
                          <span className={styles.plaquePanel}>
                            <span className={styles.plaqueLabel}>{item.label}</span>
                          </span>
                        </span>
                      </Link>
                    );
                  })}
                </nav>
              );
            default: {
              const _exhaustive: never = concept;
              return _exhaustive;
            }
          }
        })()}
      </div>
    </section>
  );
}
