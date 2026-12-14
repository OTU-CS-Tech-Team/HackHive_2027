import type { ReactNode } from "react";
import type { YearTheme } from "./themes";
import styles from "./year-room.module.css";

/**
 * Decorative SVG frames for project pages — always landscape 16:9, matching
 * Figma p20 (2024 ornate gold), p33 (2025 gold studs), p48 (2026 thin bronze).
 */
export function ProjectFrameShell({
  style,
  children,
}: {
  style: YearTheme["frameStyle"];
  children: ReactNode;
}) {
  if (style === "thin-bronze") {
    return (
      <div className={`${styles.frame} ${styles.frameLandscape} ${styles.frameThin}`}>
        <svg className={styles.frameSvg} viewBox="0 0 640 360" aria-hidden="true" preserveAspectRatio="none">
          <defs>
            <linearGradient id="g2026" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#c9a078" />
              <stop offset="50%" stopColor="#8a6844" />
              <stop offset="100%" stopColor="#5a3f28" />
            </linearGradient>
          </defs>
          <rect x="6" y="6" width="628" height="348" fill="none" stroke="url(#g2026)" strokeWidth="10" />
          <rect x="18" y="18" width="604" height="324" fill="none" stroke="#4a3420" strokeWidth="2" />
          {[
            [14, 14],
            [626, 14],
            [14, 346],
            [626, 346],
            [14, 180],
            [626, 180],
            [320, 14],
            [320, 346],
          ].map(([x, y], i) => (
            <rect key={i} x={x - 6} y={y - 6} width="12" height="12" fill="url(#g2026)" />
          ))}
        </svg>
        <div className={`${styles.frameInner} ${styles.frameInnerLandscape}`}>{children}</div>
      </div>
    );
  }

  if (style === "ornate-landscape") {
    return (
      <div className={`${styles.frame} ${styles.frameLandscape}`}>
        <svg className={styles.frameSvg} viewBox="0 0 640 360" aria-hidden="true" preserveAspectRatio="none">
          <defs>
            <linearGradient id="g2025" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#f0d78c" />
              <stop offset="40%" stopColor="#c9a227" />
              <stop offset="70%" stopColor="#8a6914" />
              <stop offset="100%" stopColor="#e8c56a" />
            </linearGradient>
          </defs>
          <rect x="8" y="8" width="624" height="344" rx="6" fill="url(#g2025)" />
          <rect x="28" y="28" width="584" height="304" rx="3" fill="#0a0a0c" />
          <rect x="36" y="36" width="568" height="288" rx="2" fill="none" stroke="#6b4e12" strokeWidth="3" />
          {[
            [28, 28],
            [612, 28],
            [28, 332],
            [612, 332],
            [320, 16],
            [320, 344],
            [16, 180],
            [624, 180],
          ].map(([x, y], i) => (
            <circle key={i} cx={x} cy={y} r={i < 4 ? 14 : 10} fill="url(#g2025)" />
          ))}
        </svg>
        <div className={`${styles.frameInner} ${styles.frameInnerLandscape}`}>{children}</div>
      </div>
    );
  }

  // 2024 ornate carved gold — landscape opening (Figma p20).
  return (
    <div className={`${styles.frame} ${styles.frameLandscape} ${styles.frameOrnate}`}>
      <svg className={styles.frameSvg} viewBox="0 0 640 360" aria-hidden="true" preserveAspectRatio="none">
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
        <rect x="8" y="8" width="624" height="344" rx="14" fill="url(#g2024)" />
        <rect x="20" y="20" width="600" height="320" rx="10" fill="url(#g2024shade)" opacity="0.5" />
        <rect x="32" y="32" width="576" height="296" rx="6" fill="url(#g2024)" />
        <rect x="48" y="48" width="544" height="264" rx="3" fill="#050403" />
        <rect x="52" y="52" width="536" height="256" rx="2" fill="none" stroke="#5a4210" strokeWidth="2" />
        {[
          [48, 48],
          [592, 48],
          [48, 312],
          [592, 312],
        ].map(([x, y], i) => (
          <circle key={i} cx={x} cy={y} r="11" fill="#f0d78c" stroke="#8a6914" strokeWidth="1.5" />
        ))}
        <path d="M320 4 C338 16 352 12 362 24 C342 22 320 32 300 24 C310 12 302 16 320 4 Z" fill="#f3df9a" />
        <path d="M320 356 C338 344 352 348 362 336 C342 338 320 328 300 336 C310 348 302 344 320 356 Z" fill="#f3df9a" />
      </svg>
      <div className={`${styles.frameInner} ${styles.frameInnerOrnate}`}>{children}</div>
    </div>
  );
}
