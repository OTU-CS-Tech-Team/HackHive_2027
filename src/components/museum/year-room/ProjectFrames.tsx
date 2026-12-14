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

  // 2024 ornate carved gold portrait (Figma p20) — thin carved rim, picture fills opening.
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
          <linearGradient id="g2024edge" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#fff3c0" />
            <stop offset="100%" stopColor="#6b4e12" />
          </linearGradient>
        </defs>
        {/* Outer carved silhouette */}
        <path
          d="M52 64 C28 36 52 14 86 24 C128 8 176 18 210 12 C244 18 292 8 334 24 C368 14 392 36 368 64
             C396 118 408 176 414 230 C408 284 396 342 368 396
             C392 424 368 446 334 436 C292 452 244 442 210 448 C176 442 128 452 86 436
             C52 446 28 424 52 396 C24 342 12 284 6 230 C12 176 24 118 52 64 Z"
          fill="url(#g2024)"
        />
        {/* Inner carved lip */}
        <path
          d="M72 84 C56 62 72 44 98 52 C132 38 172 48 210 42 C248 48 288 38 322 52 C348 44 364 62 348 84
             C372 128 382 176 388 230 C382 284 372 332 348 376
             C364 398 348 416 322 408 C288 422 248 412 210 418 C172 412 132 422 98 408
             C72 416 56 398 72 376 C48 332 38 284 32 230 C38 176 48 128 72 84 Z"
          fill="url(#g2024edge)"
          opacity="0.55"
        />
        {/* Opening — near-black mat edge only */}
        <rect x="86" y="98" width="248" height="364" rx="2" fill="#0a0806" />
        <rect x="90" y="102" width="240" height="356" rx="1" fill="none" stroke="#5a4210" strokeWidth="2" />
        {/* Crests */}
        <path d="M210 18 C230 34 248 30 258 48 C232 44 210 58 190 48 C200 30 190 34 210 18 Z" fill="#f3df9a" />
        <path d="M210 542 C230 526 248 530 258 512 C232 516 210 502 190 512 C200 530 190 526 210 542 Z" fill="#f3df9a" />
        {[
          [78, 96],
          [342, 96],
          [78, 464],
          [342, 464],
        ].map(([x, y], i) => (
          <circle key={i} cx={x} cy={y} r="9" fill="#f0d78c" stroke="#8a6914" strokeWidth="1.5" />
        ))}
      </svg>
      <div className={`${styles.frameInner} ${styles.frameInnerPortrait}`}>{children}</div>
    </div>
  );
}
