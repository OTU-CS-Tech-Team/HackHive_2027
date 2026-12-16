"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useEffect, useId, useState, useSyncExternalStore } from "react";
import { PageStyle } from "@/components/PageStyle";
import type { ArchiveCollection } from "@/data/hackhive";
import { MUSEUM_MODEL_CREDITS } from "./modelCredits";
import { museumYearHref } from "./museumNav";
import { computeRoomHexPercents, hexClipPath } from "./roomHexMath";
import { ROOM_ORDER, ROOM_THEMES, ROOM_WORLD, type MuseumYear } from "./roomThemes";
import styles from "./ThreeRoomsScreen.module.css";

const RoomsCanvas = dynamic(() => import("./RoomsCanvas"), {
  ssr: false,
  loading: () => null,
});

/** Hex silhouettes aligned to the honeycomb still (shared with 3D hit meshes). */
const ROOM_HEX_PERCENTS = computeRoomHexPercents(ROOM_WORLD);

/** One marquee half must exceed ultrawide viewports so -50% loops never leave a gap. */
const MARQUEE_PHRASE = "Hackhive Museum";
const MARQUEE_HALF = Array.from({ length: 48 }, () => MARQUEE_PHRASE);

/**
 * Archive-only navbar: transparent bar that blends into the museum's top grey
 * gradient. PageStyle toggles media="not all" on unmount so <Activity>-cached
 * pages never leak these rules onto other routes.
 */
const MUSEUM_NAVBAR_CSS = `
html [data-navbar-shell] {
  background: transparent;
  color: #f2f4f8;
}
html [data-navbar-shell]::before {
  content: "";
  position: absolute;
  z-index: -1;
  inset: 0 0 -12px;
  pointer-events: none;
  background: linear-gradient(
    180deg,
    rgba(89, 89, 89, 0.92) 0%,
    rgba(89, 89, 89, 0.55) 55%,
    rgba(89, 89, 89, 0) 100%
  );
}
html [data-navbar-shell] [data-plain-links] a {
  color: #f4f6fa;
}
html [data-navbar-shell] [data-plain-links] a:hover {
  color: #d1e933;
}
html [data-navbar-shell] :is(a, button, summary):focus-visible {
  outline: 2px solid #d1e933;
  outline-offset: 3px;
}
html [data-navbar-shell] [data-nav-cta] {
  background: #d1e933;
  color: #0a0a0c;
}
html [data-navbar-shell] [data-nav-cta]:hover {
  background: #e4f56a;
  color: #0a0a0c;
}
html [data-navbar-shell] [data-nav-logout] {
  border-color: rgba(209, 233, 51, 0.45);
  background: rgba(10, 10, 12, 0.35);
  color: #f4f6fa;
}
html [data-navbar-shell] [data-nav-logout]:hover {
  border-color: #d1e933;
  background: rgba(209, 233, 51, 0.12);
  color: #d1e933;
}
html [data-navbar-shell] [data-mobile-menu] > summary {
  color: #f4f6fa;
}
html [data-navbar-shell] [data-mobile-menu] > summary:focus-visible {
  outline-color: #d1e933;
}
html [data-navbar-shell] [data-mobile-page-navigation] {
  border-right-color: rgba(209, 233, 51, 0.18);
  background: #12141a;
  box-shadow: 8px 0 28px rgba(0, 0, 0, 0.45);
}
html [data-navbar-shell] [data-mobile-page-navigation] a {
  color: #e8ecf4;
}
html [data-navbar-shell] [data-mobile-page-navigation] a:is(:hover, :focus-visible) {
  background: rgba(209, 233, 51, 0.1);
  color: #d1e933;
}
html [data-navbar-shell] [data-mobile-page-navigation] [role="group"] {
  border-top-color: rgba(209, 233, 51, 0.16);
}
html [data-navbar-shell] [data-mobile-menu] > button {
  background: rgba(0, 0, 0, 0.55);
}
`;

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
  const [webglFailed, setWebglFailed] = useState(false);
  const [creditsOpen, setCreditsOpen] = useState(false);
  const creditsId = useId();
  const useStill = reducedMotion || webglFailed;

  // Clear sticky hover after bfcache restore / tab hide / leave so rooms never stay lifted.
  useEffect(() => {
    const clearHover = () => {
      setHovered(null);
      if (typeof document !== "undefined") document.body.style.cursor = "auto";
    };
    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted) clearHover();
    };
    const onVisibility = () => {
      if (document.visibilityState !== "visible") clearHover();
    };
    window.addEventListener("pageshow", onPageShow);
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("blur", clearHover);
    return () => {
      window.removeEventListener("pageshow", onPageShow);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("blur", clearHover);
      clearHover();
    };
  }, []);

  return (
    <section
      className={styles.screen}
      aria-label="HackHive Museum room selection"
      data-reduced-motion={useStill ? "true" : "false"}
      data-hovered-year={hovered ?? ""}
      suppressHydrationWarning
    >
      <PageStyle css={MUSEUM_NAVBAR_CSS} />

      {/* Full-bleed marquees: two identical groups; animate exactly one group width (-50%). */}
      <div className={`${styles.marquee} ${styles.marqueeTop}`} aria-hidden="true">
        <div className={styles.marqueeTrack}>
          <div className={styles.marqueeGroup}>
            {MARQUEE_HALF.map((text, index) => (
              <span key={`t-a-${index}`}>{text}</span>
            ))}
          </div>
          <div className={styles.marqueeGroup}>
            {MARQUEE_HALF.map((text, index) => (
              <span key={`t-b-${index}`}>{text}</span>
            ))}
          </div>
        </div>
      </div>
      <div className={`${styles.marquee} ${styles.marqueeBottom}`} aria-hidden="true">
        <div className={styles.marqueeTrack}>
          <div className={styles.marqueeGroup}>
            {MARQUEE_HALF.map((text, index) => (
              <span key={`b-a-${index}`}>{text}</span>
            ))}
          </div>
          <div className={styles.marqueeGroup}>
            {MARQUEE_HALF.map((text, index) => (
              <span key={`b-b-${index}`}>{text}</span>
            ))}
          </div>
        </div>
      </div>

      <div className={styles.stage}>
        {/* Canvas / still sit in an inset that clears header + marquees */}
        <div className={styles.canvasArea}>
          {useStill ? (
            <div className={styles.stillScene}>
              <div className={styles.stillFrame}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  className={styles.stillImage}
                  src="/museum/rooms/stills/three-rooms.webp"
                  alt=""
                  width={1280}
                  height={890}
                  decoding="async"
                />
                <nav className={styles.stillNav} aria-label="Choose a HackHive year room">
                  {ROOM_ORDER.map((year) => (
                    <Link
                      key={year}
                      href={museumYearHref(year)}
                      className={styles.stillHit}
                      style={{ clipPath: hexClipPath(ROOM_HEX_PERCENTS[year]) }}
                      data-year={year}
                      onFocus={() => setHovered(year)}
                      onBlur={() => setHovered((current) => (current === year ? null : current))}
                      onMouseEnter={() => setHovered(year)}
                      onMouseLeave={() => setHovered((current) => (current === year ? null : current))}
                    >
                      <span className={styles.stillHitLabel}>{ROOM_THEMES[year].label}</span>
                    </Link>
                  ))}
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
              onWebglFailed={() => setWebglFailed(true)}
            />
          )}
        </div>

        {!useStill ? (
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
