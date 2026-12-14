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

const HIT_CLASS: Record<(typeof ROOM_THEMES)[MuseumYear]["slot"], string> = {
  topLeft: styles.hitTopLeft,
  topRight: styles.hitTopRight,
  bottom: styles.hitBottom,
};

export type ThreeRoomsScreenProps = {
  collections: ArchiveCollection[];
};

/**
 * Year-selection screen: three dollhouse rooms on a blank stage.
 * Cube links go to `/hackhive/archive/{year}` (routes land in a separate PR).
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
    >
      <div className={styles.stage}>
        <div className={`${styles.marquee} ${styles.marqueeTop}`} aria-hidden="true">
          <div className={styles.marqueeTrack}>
            {marquee.map((text, index) => (
              <span key={`t-${index}`}>{text}</span>
            ))}
          </div>
        </div>

        {reducedMotion ? (
          <StaticRooms />
        ) : (
          <RoomsCanvas
            collections={collections}
            hoveredYear={hovered}
            compact={compact}
            reducedMotion={reducedMotion}
            className={styles.canvas}
          />
        )}

        <nav className={styles.hits} aria-label="Choose a HackHive year room">
          {ROOM_ORDER.map((year) => {
            const theme = ROOM_THEMES[year];
            return (
              <Link
                key={year}
                href={museumYearHref(year)}
                className={`${styles.hit} ${HIT_CLASS[theme.slot]}`}
                onMouseEnter={() => setHovered(year)}
                onMouseLeave={() => setHovered((current) => (current === year ? null : current))}
                onFocus={() => setHovered(year)}
                onBlur={() => setHovered((current) => (current === year ? null : current))}
              >
                <span className={styles.hitLabel}>{theme.label}</span>
              </Link>
            );
          })}
        </nav>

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
                  <li key={`${credit.name}-${credit.sourceUrl}`}>
                    <strong>{credit.name}</strong>
                    {" — "}
                    {credit.author}
                    {" · "}
                    <a href={credit.sourceUrl} target="_blank" rel="noopener noreferrer">
                      source
                    </a>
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

function StaticRooms() {
  return (
    <div className={styles.staticRooms} aria-hidden="true">
      {ROOM_ORDER.map((year) => {
        const theme = ROOM_THEMES[year];
        const box = ROOM_LAYOUT[theme.slot];
        return (
          <div
            key={year}
            className={styles.staticRoom}
            style={{
              left: box.left,
              top: box.top,
              width: box.width,
              height: box.height,
              ["--room-wall" as string]: theme.walls,
              ["--room-floor" as string]: theme.floor,
              ["--room-glow" as string]: theme.glow,
            }}
          >
            <div className={styles.staticFloor} />
            <p className={styles.staticYear}>{year}</p>
          </div>
        );
      })}
    </div>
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
