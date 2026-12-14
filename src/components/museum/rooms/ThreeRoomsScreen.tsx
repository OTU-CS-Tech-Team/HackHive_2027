"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useEffect, useId, useMemo, useState, useSyncExternalStore } from "react";
import type { ArchiveCollection } from "@/data/hackhive";
import { MUSEUM_MODEL_CREDITS } from "./modelCredits";
import { museumYearHref } from "./museumNav";
import { ROOM_LAYOUT, ROOM_ORDER, ROOM_THEMES, type MuseumYear } from "./roomThemes";
import styles from "./ThreeRoomsScreen.module.css";

const RoomsCanvas = dynamic(() => import("./RoomsCanvas"), {
  ssr: false,
  loading: () => null,
});

const MARQUEE = Array.from({ length: 16 }, () => "Hackhive Museum");

export type ThreeRoomsScreenProps = {
  collections: ArchiveCollection[];
};

/**
 * Year-selection screen: three dollhouse rooms on a blank stage.
 * Live canvas uses mesh raycasts; reduced-motion uses a clean still + room hit links.
 */
export default function ThreeRoomsScreen({ collections }: ThreeRoomsScreenProps) {
  const reducedMotion = useReducedMotion();
  const compact = useCompact();
  const [hovered, setHovered] = useState<MuseumYear | null>(null);
  const [creditsOpen, setCreditsOpen] = useState(false);
  const creditsId = useId();
  const marquee = useMemo(() => [...MARQUEE, ...MARQUEE], []);

  return (
    <section
      className={styles.screen}
      aria-label="HackHive Museum room selection"
      data-reduced-motion={reducedMotion ? "true" : "false"}
      suppressHydrationWarning
    >
      <div className={styles.stage}>
        <div className={`${styles.marquee} ${styles.marqueeTop}`} aria-hidden="true">
          <div className={styles.marqueeTrack}>
            {marquee.map((text, index) => (
              <span key={`t-${index}`}>{text}</span>
            ))}
          </div>
        </div>

        {/* Canvas / still sit in an inset that clears header + marquees */}
        <div className={styles.canvasArea}>
          {reducedMotion ? (
            <div className={styles.stillScene}>
              <div className={styles.stillFrame}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  className={styles.stillImage}
                  src="/museum/rooms/stills/three-rooms.webp"
                  alt=""
                  width={1440}
                  height={677}
                  decoding="async"
                />
                <nav className={styles.stillNav} aria-label="Choose a HackHive year room">
                  {ROOM_ORDER.map((year) => {
                    const layout = ROOM_LAYOUT[ROOM_THEMES[year].slot];
                    return (
                      <Link
                        key={year}
                        href={museumYearHref(year)}
                        className={styles.stillHit}
                        style={{
                          left: layout.left,
                          top: layout.top,
                          width: layout.width,
                          height: layout.height,
                        }}
                        onFocus={() => setHovered(year)}
                        onBlur={() => setHovered((current) => (current === year ? null : current))}
                        onMouseEnter={() => setHovered(year)}
                        onMouseLeave={() => setHovered((current) => (current === year ? null : current))}
                      >
                        <span className={styles.stillHitLabel}>{ROOM_THEMES[year].label}</span>
                      </Link>
                    );
                  })}
                </nav>
              </div>
            </div>
          ) : (
            <RoomsCanvas
              collections={collections}
              hoveredYear={hovered}
              onHoverYear={setHovered}
              compact={compact}
              className={styles.canvas}
            />
          )}
        </div>

        {!reducedMotion ? (
          <nav className={styles.keyboardNav} aria-label="Choose a HackHive year room">
            {ROOM_ORDER.map((year) => (
              <Link
                key={year}
                href={museumYearHref(year)}
                className={styles.keyboardLink}
                onFocus={() => setHovered(year)}
                onBlur={() => setHovered((current) => (current === year ? null : current))}
              >
                {ROOM_THEMES[year].label}
              </Link>
            ))}
          </nav>
        ) : null}

        <p className={styles.hint}>Choose a room to explore our HackHives</p>

        <div className={`${styles.marquee} ${styles.marqueeBottom}`} aria-hidden="true">
          <div className={styles.marqueeTrack}>
            {marquee.map((text, index) => (
              <span key={`b-${index}`}>{text}</span>
            ))}
          </div>
        </div>

        <div className={styles.creditsWrap}>
          <button
            type="button"
            className={styles.creditsButton}
            aria-expanded={creditsOpen}
            aria-controls={creditsId}
            onClick={() => setCreditsOpen((open) => !open)}
          >
            Credits
          </button>
          {creditsOpen ? (
            <div id={creditsId} className={styles.creditsDialog} role="region" aria-label="Model credits">
              <h2>Model credits</h2>
              <ul className={styles.creditsList}>
                {MUSEUM_MODEL_CREDITS.map((credit) => (
                  <li key={`${credit.name}-${credit.author}`}>
                    <strong>{credit.name}</strong>
                    {" — "}
                    {credit.author}
                    {credit.sourceUrl ? (
                      <>
                        {" · "}
                        <a href={credit.sourceUrl} target="_blank" rel="noopener noreferrer">
                          source
                        </a>
                      </>
                    ) : null}
                    <span className={styles.creditsMeta}>
                      {credit.licence}
                      {" · "}
                      {credit.status === "shipped" ? "shipped GLB" : "coded stand-in"}
                      {credit.licence.toLowerCase().includes("cc-by") ? " · attribution required" : ""}
                      {credit.notes ? ` · ${credit.notes}` : ""}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
      </div>
    </section>
  );
}

function subscribeReduced(onChange: () => void) {
  const query = window.matchMedia("(prefers-reduced-motion: reduce)");
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

function reducedSnapshot() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function useReducedMotion() {
  return useSyncExternalStore(subscribeReduced, reducedSnapshot, () => false);
}

function useCompact() {
  const [compact, setCompact] = useState(false);
  useEffect(() => {
    const query = window.matchMedia("(max-width: 720px)");
    const sync = () => setCompact(query.matches);
    sync();
    query.addEventListener("change", sync);
    return () => query.removeEventListener("change", sync);
  }, []);
  return compact;
}
