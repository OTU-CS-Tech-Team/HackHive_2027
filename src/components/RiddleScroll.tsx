"use client";

import type { ReactNode } from "react";
import { useEffect, useId, useRef, useState } from "react";
import styles from "./RiddleScroll.module.css";

export interface ScrollStage {
  title: string;
  lines: string[];
}

const ROMAN = ["I", "II", "III", "IV", "V", "VI"];

// A riddle line can mention a relic as {kind}, e.g. "a {star}, a {feather}". That renders the relic's picture
// next to its name, and crosses the name out once that relic has been collected.
function renderLine(line: string, collected: ReadonlySet<string>, icons: Record<string, string>): ReactNode[] {
  return line.split(/(\{\w+\})/g).map((part, i) => {
    const match = /^\{(\w+)\}$/.exec(part);
    if (!match) return part;
    const kind = match[1];
    const done = collected.has(kind);
    return (
      <span key={i} className={`${styles.relic} ${done ? styles.relicDone : ""}`}>
        {icons[kind] && (
          // eslint-disable-next-line @next/next/no-img-element -- tiny data-URL picture made by the map scene
          <img className={styles.relicIcon} src={icons[kind]} alt="" />
        )}
        <span className={styles.relicWord}></span>
      </span>
    );
  });
}

// A parchment scroll that rises from the bottom of the SCREEN. Closed, the top roll (with the title on it)
// peeks above the bottom edge. Click it and the scroll slides up into view, resting a little above the
// bottom edge so the strip underneath stays clear. It lists the hunt's stages; each one gets struck out
// as `completed` goes up. Click the roll again, press Escape, or press anywhere outside the scroll to
// tuck it away.
export function RiddleScroll({
  title = "A Hunt For Sore Eyes",
  stages,
  completed = 0,
  footer,
  defaultOpen = false,
  collectedKinds = [],
  relicIcons = {},
}: {
  title?: string;
  stages: ScrollStage[];
  completed?: number; // how many stages are done (0..stages.length)
  footer?: ReactNode;
  defaultOpen?: boolean;
  collectedKinds?: string[]; // relic kinds picked up so far, e.g. ["star", "coin"]
  relicIcons?: Record<string, string>; // kind -> picture (data URL)
}) {
  const [open, setOpen] = useState(defaultOpen);
  const bodyId = useId();
  const scrollRef = useRef<HTMLDivElement>(null);
  const collectedSet = new Set(collectedKinds);

  // While open: Escape closes the scroll, and so does pressing anywhere outside it.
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
          {/* the title is always visible, even while the scroll is closed */}
          <span className={styles.rollLabel}>
            <span className={styles.rollTitle}>{title}</span>
            <span className={styles.rollHint} aria-hidden="true">
              {open ? "" :"click to roll up "}
            </span>
          </span>
        </button>

        {/* The sheet that hangs below the roll */}
        <div id={bodyId} className={styles.sheet} inert={!open} role="region" aria-label="Riddles">
          <div className={styles.paper} />
          <div className={styles.text}>
            {stages.map((stage, i) => {
              const done = i < completed;
              return (
                <section
                  key={i}
                  className={`${styles.stage} ${done ? styles.done : ""}`}
                  style={{ transitionDelay: `${0.35 + i * 0.18}s` }}
                  aria-label={`Riddle ${ROMAN[i] ?? i + 1}${done ? " (solved)" : ""}`}
                >
                  <p className={styles.stageTitle}>
                    {ROMAN[i] ?? i + 1}. {stage.title}
                  </p>
                  <p className={styles.stageText}>
                    {/* one inline span, so the strike-through draws across every line in turn */}
                    <span className={styles.struck}>
                      {stage.lines.map((line, k) => (
                        <span key={k}>
                          {renderLine(line, collectedSet, relicIcons)}
                          {k < stage.lines.length - 1 && <br />}
                        </span>
                      ))}
                    </span>
                  </p>
                </section>
              );
            })}

            <div className={styles.rule} aria-hidden="true" />
            {footer && <p className={styles.footer}>{footer}</p>}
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