"use client";

import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import Link from "next/link";
import {
  MUSEUM_MENU,
  isModifiedClick,
  scrollToMuseumTarget,
} from "./museumMenuShared";
import styles from "./AdmissionTicketsMenu.module.css";

type Props = {
  reducedMotion: boolean;
};

export default function AdmissionTicketsMenu({ reducedMotion }: Props) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [stampingIndex, setStampingIndex] = useState<number | null>(null);
  const [coarsePointer, setCoarsePointer] = useState(false);
  const itemRefs = useRef<Array<HTMLAnchorElement | null>>([]);
  const stampTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const media = window.matchMedia("(pointer: coarse)");
    const sync = () => setCoarsePointer(media.matches);
    sync();
    media.addEventListener("change", sync);
    return () => {
      media.removeEventListener("change", sync);
      if (stampTimer.current) clearTimeout(stampTimer.current);
    };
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
    <nav
      className={styles.menu}
      aria-label="Museum menu"
      onKeyDown={onMenuKeyDown}
    >
      <ul className={styles.list}>
        {MUSEUM_MENU.map((item, index) => {
          const isActive = index === activeIndex;
          const isMain = item.year === "enter";
          const isStamping = stampingIndex === index;
          return (
            <li
              key={item.label}
              className={[
                styles.item,
                isMain ? styles.mainItem : styles.stubItem,
              ].join(" ")}
            >
              <Link
                href={item.href}
                ref={(node) => {
                  itemRefs.current[index] = node;
                }}
                className={[
                  styles.ticket,
                  styles[`year_${item.year}`],
                  isMain ? styles.mainTicket : styles.stubTicket,
                  isActive ? styles.active : "",
                  isStamping ? styles.stamping : "",
                  coarsePointer ? styles.touch : "",
                ].filter(Boolean).join(" ")}
                aria-label={item.label}
                tabIndex={isActive ? 0 : -1}
                aria-current={isActive ? "true" : undefined}
                onMouseEnter={() => {
                  if (!coarsePointer) setActiveIndex(index);
                }}
                onFocus={() => setActiveIndex(index)}
                onClick={(event) => {
                  if (isModifiedClick(event)) return;

                  if (coarsePointer) {
                    event.preventDefault();
                    setActiveIndex(index);
                    setStampingIndex(index);
                    if (stampTimer.current) clearTimeout(stampTimer.current);
                    stampTimer.current = setTimeout(() => {
                      setStampingIndex(null);
                      scrollToMuseumTarget(item.targetId, reducedMotion);
                    }, reducedMotion ? 0 : 320);
                    return;
                  }

                  if (!scrollToMuseumTarget(item.targetId, reducedMotion)) return;
                  event.preventDefault();
                }}
              >
                <span className={styles.perforation} aria-hidden="true" />
                <span className={styles.paper} aria-hidden="true" />
                <span className={styles.body}>
                  <span className={styles.kicker} aria-hidden="true">
                    {isMain ? "Admission" : "Exhibit pass"}
                  </span>
                  <span className={styles.label}>{item.label}</span>
                  <span className={styles.meta} aria-hidden="true">
                    {isMain ? "General entry" : `Archive ${item.year}`}
                  </span>
                </span>
                <span className={styles.stub} aria-hidden="true">
                  <span className={styles.stamp}>
                    {item.year === "enter" ? "HH" : item.year}
                  </span>
                </span>
                <span className={styles.admitStamp} aria-hidden="true">ADMITTED</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
