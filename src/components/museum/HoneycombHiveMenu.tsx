"use client";

import { useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import Link from "next/link";
import {
  MUSEUM_MENU,
  isModifiedClick,
  scrollToMuseumTarget,
  type MuseumMenuItem,
} from "./museumMenuShared";
import styles from "./HoneycombHiveMenu.module.css";

type Props = {
  reducedMotion: boolean;
};

const YEAR_GLOW = {
  enter: "#e8c45a",
  "2024": "#f0c14a",
  "2025": "#6a82b8",
  "2026": "#f2f6fb",
} as const;

function Silhouette({ year }: { year: MuseumMenuItem["year"] }) {
  switch (year) {
    case "enter":
      return (
        <svg className={styles.silhouette} viewBox="0 0 64 48" aria-hidden="true">
          <path
            d="M8 40 V22 L32 8 L56 22 V40"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
          <path d="M24 40 V28 H40 V40" fill="none" stroke="currentColor" strokeWidth="1.6" />
          <path d="M14 22 V40 M50 22 V40" fill="none" stroke="currentColor" strokeWidth="1.2" />
          <path d="M20 18 V40 M44 18 V40" fill="none" stroke="currentColor" strokeWidth="1" opacity="0.7" />
        </svg>
      );
    case "2024":
      return (
        <svg className={styles.silhouette} viewBox="0 0 64 48" aria-hidden="true">
          <path
            d="M18 38 H46 V34 L40 28 H24 L18 34 Z"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          <path d="M24 28 V18 L32 12 L40 18 V28" fill="none" stroke="currentColor" strokeWidth="1.5" />
          <circle cx="32" cy="21" r="3.2" fill="none" stroke="currentColor" strokeWidth="1.3" />
          <path d="M28 38 V42 H36 V38" fill="none" stroke="currentColor" strokeWidth="1.3" />
        </svg>
      );
    case "2025":
      return (
        <svg className={styles.silhouette} viewBox="0 0 64 48" aria-hidden="true">
          <rect x="12" y="12" width="40" height="26" rx="2.5" fill="none" stroke="currentColor" strokeWidth="1.5" />
          <path d="M12 32 H52" stroke="currentColor" strokeWidth="1.2" />
          <path d="M26 42 H38" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
          <path d="M32 38 V42" stroke="currentColor" strokeWidth="1.4" />
          <circle cx="46" cy="18" r="1.2" fill="currentColor" />
        </svg>
      );
    case "2026":
      return (
        <svg className={styles.silhouette} viewBox="0 0 64 48" aria-hidden="true">
          <path
            d="M32 8 C40 8 46 14 46 22 C46 28 42 32 38 34 V38 H26 V34 C22 32 18 28 18 22 C18 14 24 8 32 8 Z"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
          />
          <path d="M26 38 H38 M28 42 H36" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
          <path d="M32 14 V24 M27 19 H37" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" opacity="0.85" />
        </svg>
      );
    default: {
      const _exhaustive: never = year;
      return _exhaustive;
    }
  }
}

function FloorPlan({
  activeYear,
  reducedMotion,
}: {
  activeYear: MuseumMenuItem["year"];
  reducedMotion: boolean;
}) {
  const pinClass = [
    styles.pin,
    styles[`pin_${activeYear}`],
    reducedMotion ? styles.pinStatic : "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <div className={styles.plan} aria-hidden="true">
      <div className={styles.planLabel}>Floor plan</div>
      <div className={styles.planGrid}>
        <div
          className={[
            styles.room,
            styles.room2024,
            activeYear === "2024" ? styles.roomLit : "",
          ].filter(Boolean).join(" ")}
        >
          <span>2024</span>
        </div>
        <div
          className={[
            styles.room,
            styles.room2026,
            activeYear === "2026" ? styles.roomLit : "",
          ].filter(Boolean).join(" ")}
        >
          <span>2026</span>
        </div>
        <div
          className={[
            styles.room,
            styles.room2025,
            activeYear === "2025" ? styles.roomLit : "",
          ].filter(Boolean).join(" ")}
        >
          <span>2025</span>
        </div>
        <div
          className={[
            styles.entrance,
            activeYear === "enter" ? styles.entranceLit : "",
          ].filter(Boolean).join(" ")}
        >
          <span>Entry</span>
        </div>
        <span className={pinClass} />
      </div>
    </div>
  );
}

export default function HoneycombHiveMenu({ reducedMotion }: Props) {
  const [activeIndex, setActiveIndex] = useState(0);
  const itemRefs = useRef<Array<HTMLAnchorElement | null>>([]);

  const activateItem = (index: number) => {
    setActiveIndex(index);
    itemRefs.current[index]?.focus();
  };

  const onMenuKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (event.key === "ArrowDown" || event.key === "ArrowRight") {
      event.preventDefault();
      activateItem((activeIndex + 1) % MUSEUM_MENU.length);
      return;
    }
    if (event.key === "ArrowUp" || event.key === "ArrowLeft") {
      event.preventDefault();
      activateItem((activeIndex - 1 + MUSEUM_MENU.length) % MUSEUM_MENU.length);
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

  const activeYear = MUSEUM_MENU[activeIndex]?.year ?? "enter";

  const renderHex = (item: MuseumMenuItem, index: number, extraClass: string): ReactNode => {
    const isActive = index === activeIndex;
    return (
      <Link
        key={item.label}
        href={item.href}
        ref={(node) => {
          itemRefs.current[index] = node;
        }}
        className={[
          styles.hex,
          styles[`hex_${item.year}`],
          extraClass,
          isActive ? styles.active : "",
          reducedMotion ? styles.noMotion : "",
        ].filter(Boolean).join(" ")}
        style={{ ["--case-glow" as string]: YEAR_GLOW[item.year] }}
        aria-label={item.label}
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
        <span className={styles.hexFrame} aria-hidden="true" />
        <span className={styles.hexGlass}>
          <span className={styles.reflection} aria-hidden="true" />
          <Silhouette year={item.year} />
          <span className={styles.hexLabel}>{item.label}</span>
        </span>
      </Link>
    );
  };

  // Indices match MUSEUM_MENU: 0 Enter, 1 2026, 2 2025, 3 2024
  return (
    <nav
      className={styles.menu}
      aria-label="Museum menu"
      data-active-year={activeYear}
      onKeyDown={onMenuKeyDown}
    >
      <div className={styles.panel}>
        <FloorPlan activeYear={activeYear} reducedMotion={reducedMotion} />

        <div className={styles.honeycomb}>
          {renderHex(MUSEUM_MENU[1], 1, styles.hex2026)}
          {renderHex(MUSEUM_MENU[0], 0, styles.hexEnter)}
          {renderHex(MUSEUM_MENU[2], 2, styles.hex2025)}
          {renderHex(MUSEUM_MENU[3], 3, styles.hex2024)}
        </div>
      </div>
    </nav>
  );
}
