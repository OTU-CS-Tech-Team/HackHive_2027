import type { ReactNode } from "react";
import type { YearTheme } from "./themes";
import styles from "./year-room.module.css";

/** Decorative SVG frames matching the Figma painting styles per year. */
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
        <svg className={styles.frameSvg} viewBox="0 0 640 460" aria-hidden="true">
          <defs>
            <linearGradient id="g2025" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#f0d78c" />
              <stop offset="35%" stopColor="#b8860b" />
              <stop offset="70%" stopColor="#8a6914" />
              <stop offset="100%" stopColor="#e8c56a" />
            </linearGradient>
            <linearGradient id="g2025inner" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#5c4010" />
              <stop offset="100%" stopColor="#2a1c08" />
            </linearGradient>
          </defs>
          <rect x="10" y="10" width="620" height="440" rx="10" fill="url(#g2025)" />
          <rect x="34" y="34" width="572" height="392" rx="6" fill="url(#g2025inner)" />
          <rect x="48" y="48" width="544" height="364" rx="4" fill="#0e0c08" />
          {[
            [34, 34],
            [606, 34],
            [34, 426],
            [606, 426],
            [320, 22],
            [320, 438],
            [22, 230],
            [618, 230],
          ].map(([x, y], i) => (
            <circle key={i} cx={x} cy={y} r={i < 4 ? 18 : 13} fill="url(#g2025)" stroke="#6b4e12" strokeWidth="2" />
          ))}
        </svg>
        <div className={styles.frameInner}>{children}</div>
      </div>
    );
  }

  if (style === "thin-bronze") {
    return (
      <div className={`${styles.frame} ${styles.frameThin}`}>
        <svg className={styles.frameSvg} viewBox="0 0 420 560" aria-hidden="true">
          <defs>
            <linearGradient id="g2026" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#c9a078" />
              <stop offset="45%" stopColor="#8a6844" />
              <stop offset="100%" stopColor="#6e4f32" />
            </linearGradient>
          </defs>
          <rect x="8" y="8" width="404" height="544" fill="none" stroke="url(#g2026)" strokeWidth="12" />
          <rect x="22" y="22" width="376" height="516" fill="none" stroke="#5a3f28" strokeWidth="3" />
          <rect x="30" y="30" width="360" height="500" fill="#0a0a0a" />
          {[
            [18, 18],
            [402, 18],
            [18, 542],
            [402, 542],
            [18, 280],
            [402, 280],
          ].map(([x, y], i) => (
            <rect key={i} x={x - 7} y={y - 7} width="14" height="14" fill="url(#g2026)" />
          ))}
        </svg>
        <div className={`${styles.frameInner} ${styles.frameInnerThin}`}>{children}</div>
      </div>
    );
  }

  return (
    <div className={`${styles.frame} ${styles.framePortrait}`}>
      <svg className={styles.frameSvg} viewBox="0 0 420 560" aria-hidden="true">
        <defs>
          <linearGradient id="g2024" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#f3df9a" />
            <stop offset="30%" stopColor="#d4af37" />
            <stop offset="55%" stopColor="#8a6914" />
            <stop offset="100%" stopColor="#e8c56a" />
          </linearGradient>
          <radialGradient id="g2024shine" cx="30%" cy="25%" r="70%">
            <stop offset="0%" stopColor="#fff3c0" stopOpacity="0.55" />
            <stop offset="100%" stopColor="#d4af37" stopOpacity="0" />
          </radialGradient>
        </defs>
        <path
          d="M48 78 C24 42 48 16 84 28 C130 8 180 20 210 12 C240 20 290 8 336 28 C372 16 396 42 372 78
             C398 130 408 185 414 230 C408 275 398 330 372 382
             C396 418 372 444 336 432 C290 452 240 440 210 448 C180 440 130 452 84 432
             C48 444 24 418 48 382 C22 330 12 275 6 230 C12 185 22 130 48 78 Z"
          fill="url(#g2024)"
        />
        <path
          d="M48 78 C24 42 48 16 84 28 C130 8 180 20 210 12 C240 20 290 8 336 28 C372 16 396 42 372 78
             C398 130 408 185 414 230 C408 275 398 330 372 382
             C396 418 372 444 336 432 C290 452 240 440 210 448 C180 440 130 452 84 432
             C48 444 24 418 48 382 C22 330 12 275 6 230 C12 185 22 130 48 78 Z"
          fill="url(#g2024shine)"
        />
        <rect x="78" y="98" width="264" height="364" rx="4" fill="#1a1408" />
        <rect x="88" y="108" width="244" height="344" rx="2" fill="none" stroke="#6b4e12" strokeWidth="4" />
        <path d="M210 22 C232 40 252 36 264 56 C232 50 210 68 188 56 C200 36 188 40 210 22 Z" fill="#f3df9a" />
        <path d="M210 538 C232 520 252 524 264 504 C232 510 210 492 188 504 C200 524 188 520 210 538 Z" fill="#f3df9a" />
        {[
          [70, 90],
          [350, 90],
          [70, 470],
          [350, 470],
        ].map(([x, y], i) => (
          <circle key={i} cx={x} cy={y} r="11" fill="#f0d78c" stroke="#8a6914" strokeWidth="2" />
        ))}
      </svg>
      <div className={`${styles.frameInner} ${styles.frameInnerPortrait}`}>{children}</div>
    </div>
  );
}
