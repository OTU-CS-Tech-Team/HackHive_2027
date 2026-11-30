"use client";

import { useEffect, useId, useRef, useState } from "react";
import styles from "./RiddleScroll.module.css";

const DEFAULT_RIDDLE = [
  "I have cities, but no houses.",
  "I have mountains, but no trees.",
  "I have water, but no fish.",
  "I have a trail of red, but never a wound.",
  "What am I?",
];

// A parchment scroll docked to the bottom of the screen. Closed, only the top roll peeks above the
// bottom edge. Click it and the whole scroll slides up into view with the riddle on it. Click the roll
// again (or press Escape) to tuck it away.
export function RiddleScroll({
  title = "A Riddle, Matey",
  riddle = DEFAULT_RIDDLE,
  footer = "Answer true, and the first egg be yours.",
  defaultOpen = false,
}: {
  title?: string;
  riddle?: string[];
  footer?: string;
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const bodyId = useId();
  const scrollRef = useRef<HTMLDivElement>(null);

  // While open: Escape closes the scroll, and so does pressing anywhere outside it.
  // (Pressing the scroll itself is left alone, so reading or scrolling the text is safe.)
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === "Escape") setOpen(false);
    };
    const onPointerDown = (event: PointerEvent): void => {
      const target = event.target;
      if (scrollRef.current && target instanceof Node && !scrollRef.current.contains(target)) {
        setOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointerDown);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointerDown);
    };
  }, [open]);

  return (
    <div className={styles.dock}>
      {/* Shared SVG filter that roughens edges so the paper looks torn and old */}
      <svg width="0" height="0" aria-hidden="true" focusable="false" className={styles.defs}>
        <defs>
          <filter id="riddle-scroll-rag" x="-6%" y="-6%" width="112%" height="112%">
            <feTurbulence type="fractalNoise" baseFrequency="0.035 0.05" numOctaves="3" seed="4" result="noise" />
            <feDisplacementMap in="SourceGraphic" in2="noise" scale="13" xChannelSelector="R" yChannelSelector="G" />
          </filter>
        </defs>
      </svg>

      <div ref={scrollRef} className={`${styles.scroll} ${open ? styles.open : ""}`}>
        {/* The top roll: the only part you can see until the scroll is opened */}
        <button
          type="button"
          className={styles.roll}
          onClick={() => setOpen((value) => !value)}
          aria-expanded={open}
          aria-controls={bodyId}
          aria-label={open ? "Roll the scroll back up" : "Unroll the scroll"}
        >
          <span className={styles.rollFace} />
          <span className={styles.rollHint} aria-hidden="true">
          </span>
        </button>

        {/* The sheet that hangs below the roll */}
        <div id={bodyId} className={styles.sheet} inert={!open} role="region" aria-label="Riddle">
          <div className={styles.paper} />
          <div className={styles.text}>
            <p className={styles.title}>{title}</p>
            <div className={styles.rule} aria-hidden="true" />
            <div className={styles.lines}>
              {riddle.map((line, i) => (
                <p key={i} style={{ transitionDelay: `${0.35 + i * 0.12}s` }}>
                  {line}
                </p>
              ))}
            </div>
            <div className={styles.rule} aria-hidden="true" />
            <p className={styles.footer}>{footer}</p>
          </div>
        </div>

        {/* Bottom roll */}
        <div className={styles.rollBottom} aria-hidden="true">
          <span className={styles.rollFace} />
        </div>
      </div>
    </div>
  );
}