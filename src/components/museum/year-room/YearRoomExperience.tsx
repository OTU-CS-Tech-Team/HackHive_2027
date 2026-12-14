"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import type { HackHiveProject } from "@/types/hackhive";
import { PageStyle } from "@/components/PageStyle";
import { YEAR_THEMES, type ArchiveYear } from "./themes";
import styles from "./year-room.module.css";

const YearRoomCanvas = dynamic(() => import("./YearRoomCanvas"), {
  ssr: false,
  loading: () => <div className={styles.canvasWrap} aria-hidden />,
});

const NAVBAR_YEAR_ROOM = `
html, body { background: #050505; }
html [data-navbar-shell] { background: transparent; color: #f5f5f0; }
html [data-navbar-shell]::before {
  content: "";
  position: absolute;
  z-index: -1;
  inset: 0 0 -16px;
  pointer-events: none;
  background: linear-gradient(#000 0%, #000c 55%, #0000 100%);
}
html [data-navbar-shell] :is(a, summary) { color: #f5f5f0; }
html [data-navbar-shell] nav a:hover { color: #c8f542; }
html [data-navbar-shell] :is(a, button, summary):focus-visible { outline: 2px solid #c8f542; outline-offset: 3px; }
html [data-navbar-shell] [data-nav-cta] { border-radius: 999px; background: #c8f542; color: #1a1a10; }
html [data-navbar-shell] [data-mobile-page-navigation] { background: #050505; }
`;

export default function YearRoomExperience({
  year,
  projects,
}: {
  year: ArchiveYear;
  projects: HackHiveProject[];
}) {
  const theme = YEAR_THEMES[year];
  const router = useRouter();
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const hovered = useMemo(
    () => projects.find((project) => project.id === hoveredId) ?? null,
    [hoveredId, projects],
  );

  return (
    <main className={styles.page} style={{ background: theme.background }}>
      <PageStyle css={NAVBAR_YEAR_ROOM} />
      <YearRoomCanvas
        theme={theme}
        projects={projects}
        hoveredId={hoveredId}
        onHover={setHoveredId}
        onSelect={(id) => router.push(`/hackhive/archive/${year}/${id}`)}
      />
      <div className={styles.chrome}>
        <Link href="/hackhive/archive" className={styles.back} aria-label="Back to HackHive archive">
          <span aria-hidden="true">←</span> Back
        </Link>
        {hovered && <p className={styles.hoverName}>{hovered.title}</p>}
        <p className={styles.yearLabel}>{theme.label}</p>
        <p className={styles.hint}>
          Rotate or Zoom to explore the museum
          <svg className={styles.hintIcon} viewBox="0 0 24 24" aria-hidden="true">
            <path
              d="M12 5V2L8 6l4 4V7a5 5 0 1 1-5 5H5a7 7 0 1 0 7-7z"
              fill="currentColor"
            />
          </svg>
        </p>
      </div>
    </main>
  );
}
