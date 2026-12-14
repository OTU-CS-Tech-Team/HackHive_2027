"use client";

import { useRef, useState, type KeyboardEvent } from "react";
import Link from "next/link";
import {
  MUSEUM_MENU,
  isModifiedClick,
  scrollToMuseumTarget,
} from "./museumMenuShared";
import styles from "./ExhibitSpotlightMenu.module.css";

type Props = {
  reducedMotion: boolean;
};

export default function ExhibitSpotlightMenu({ reducedMotion }: Props) {
  const [activeIndex, setActiveIndex] = useState(0);
  const itemRefs = useRef<Array<HTMLAnchorElement | null>>([]);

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

  const activeYear = MUSEUM_MENU[activeIndex]?.year ?? "enter";
  // Aim the cone at the active placard (Enter Museum at top → 2024 at bottom).
  const spotTop = `${6 + activeIndex * 22}%`;

  return (
    <nav
      className={styles.menu}
      aria-label="Museum menu"
      data-active-year={activeYear}
      onKeyDown={onMenuKeyDown}
    >
      <div className={styles.wall} aria-hidden="true">
        <span
          className={`${styles.spotlight} ${styles[`spot_${activeYear}`]}`}
          style={{ top: spotTop }}
        />
        {!reducedMotion && (
          <span className={styles.motes}>
            <i /><i /><i /><i /><i /><i />
          </span>
        )}
      </div>

      <ul className={styles.list}>
        {MUSEUM_MENU.map((item, index) => {
          const isActive = index === activeIndex;
          return (
            <li key={item.label} className={styles.item}>
              <Link
                href={item.href}
                ref={(node) => {
                  itemRefs.current[index] = node;
                }}
                className={[
                  styles.placard,
                  styles[`year_${item.year}`],
                  isActive ? styles.active : styles.dimmed,
                ].join(" ")}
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
                <span className={styles.engraving} aria-hidden="true" />
                <span className={styles.label}>{item.label}</span>
                {item.year !== "enter" && (
                  <span className={styles.yearMark} aria-hidden="true">{item.year}</span>
                )}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
