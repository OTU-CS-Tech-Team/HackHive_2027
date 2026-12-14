import type { ReactNode } from "react";
import type { YearTheme } from "./themes";
import styles from "./year-room.module.css";

/** Decorative SVG frames matching Figma p20 / p33 / p48 — picture fills the opening. */
export function ProjectFrameShell({
  style,
  children,
}: {
  style: YearTheme["frameStyle"];
  children: ReactNode;
}) {
  if (style === "ornate-landscape") {
    return (
      <div className={`${styles.frame} ${styles.frameLandscape}`}>
        <svg className={styles.frameSvg} viewBox="0 0 640 460" aria-hidden="true" preserveAspectRatio="none">
          <defs>
            <linearGradient id="g2025" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#f0d78c" />
              <stop offset="40%" stopColor="#c9a227" />
              <stop offset="70%" stopColor="#8a6914" />
              <stop offset="100%" stopColor="#e8c56a" />
            </linearGradient>
          </defs>
          <rect x="8" y="8" width="624" height="444" rx="6" fill="url(#g2025)" />
          <rect x="28" y="28" width="584" height="404" rx="3" fill="#0a0a0c" />
          <rect x="36" y="36" width="568" height="388" rx="2" fill="none" stroke="#6b4e12" strokeWidth="3" />
          {[
            [28, 28],
            [612, 28],
            [28, 432],
            [612, 432],
            [320, 16],
            [320, 444],
            [16, 230],
            [624, 230],
          ].map(([x, y], i) => (
            <circle key={i} cx={x} cy={y} r={i < 4 ? 14 : 10} fill="url(#g2025)" />
          ))}
        </svg>
        <div className={`${styles.frameInner} ${styles.frameInnerLandscape}`}>{children}</div>
      </div>
    );
  }

  if (style === "thin-bronze") {
    return (
      <div className={`${styles.frame} ${styles.frameThin}`}>
        <svg className={styles.frameSvg} viewBox="0 0 420 560" aria-hidden="true" preserveAspectRatio="none">
          <defs>
            <linearGradient id="g2026" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#c9a078" />
              <stop offset="50%" stopColor="#8a6844" />
              <stop offset="100%" stopColor="#5a3f28" />
            </linearGradient>
          </defs>
          <rect x="6" y="6" width="408" height="548" fill="none" stroke="url(#g2026)" strokeWidth="10" />
          <rect x="18" y="18" width="384" height="524" fill="none" stroke="#4a3420" strokeWidth="2" />
          {[
            [14, 14],
            [406, 14],
            [14, 546],
            [406, 546],
            [14, 280],
            [406, 280],
          ].map(([x, y], i) => (
            <rect key={i} x={x - 6} y={y - 6} width="12" height="12" fill="url(#g2026)" />
          ))}
        </svg>
        <div className={`${styles.frameInner} ${styles.frameInnerThin}`}>{children}</div>
      </div>
    );
  }

  // 2024 ornate carved gold portrait (Figma p20) — rectangular rim, picture fills opening.
  return (
    <div className={`${styles.frame} ${styles.framePortrait}`}>
      <svg className={styles.frameSvg} viewBox="0 0 420 560" aria-hidden="true" preserveAspectRatio="none">
        <defs>
          <linearGradient id="g2024" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#f6e7a8" />
            <stop offset="28%" stopColor="#d4af37" />
            <stop offset="55%" stopColor="#8a6914" />
            <stop offset="78%" stopColor="#c9a227" />
            <stop offset="100%" stopColor="#f0d78c" />
          </linearGradient>
          <linearGradient id="g2024shade" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#fff3c0" />
            <stop offset="50%" stopColor="#b8860b" />
            <stop offset="100%" stopColor="#6b4e12" />
          </linearGradient>
        </defs>
        {/* Outer carved rectangle with soft corner flourishes */}
        <rect x="10" y="10" width="400" height="540" rx="18" fill="url(#g2024)" />
        <rect x="22" y="22" width="376" height="516" rx="12" fill="url(#g2024shade)" opacity="0.55" />
        <rect x="34" y="34" width="352" height="492" rx="8" fill="url(#g2024)" />
        {/* Picture opening — fills almost to the carved rim */}
        <rect x="48" y="52" width="324" height="456" rx="4" fill="#050403" />
        <rect x="52" y="56" width="316" height="448" rx="2" fill="none" stroke="#5a4210" strokeWidth="2" />
        {/* Corner bosses */}
        {[
          [48, 52],
          [372, 52],
          [48, 508],
          [372, 508],
        ].map(([x, y], i) => (
          <circle key={i} cx={x} cy={y} r="11" fill="#f0d78c" stroke="#8a6914" strokeWidth="1.5" />
        ))}
        {/* Crests */}
        <path d="M210 6 C228 20 242 16 252 30 C232 28 210 40 190 30 C200 16 192 20 210 6 Z" fill="#f3df9a" />
        <path d="M210 554 C228 540 242 544 252 530 C232 532 210 520 190 530 C200 544 192 540 210 554 Z" fill="#f3df9a" />
      </svg>
      <div className={`${styles.frameInner} ${styles.frameInnerPortrait}`}>{children}</div>
    </div>
  );
}
