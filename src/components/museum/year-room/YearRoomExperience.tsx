"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useMemo, useRef, useState } from "react";
import type { HackHiveProject } from "@/types/hackhive";
import { PageStyle } from "@/components/PageStyle";
import { MUSEUM_NAVBAR_CSS } from "./museumNavbar";
import { PAINT_POP_VARIANTS, parsePaintPop } from "./paintingPop";
import { YEAR_THEMES, type ArchiveYear } from "./themes";
import styles from "./year-room.module.css";

const YearRoomCanvas = dynamic(() => import("./YearRoomCanvas"), {
  ssr: false,
  loading: () => <div className={styles.canvasWrap} aria-hidden />,
});

function YearRoomExperienceInner({
  year,
  projects,
}: {
  year: ArchiveYear;
  projects: HackHiveProject[];
}) {
  const theme = YEAR_THEMES[year];
  const router = useRouter();
  const searchParams = useSearchParams();
  const paintPop = PAINT_POP_VARIANTS[parsePaintPop(searchParams.get("pop"))];
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [leaving, setLeaving] = useState(false);
  const navTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hovered = useMemo(
    () => projects.find((project) => project.id === hoveredId) ?? null,
    [hoveredId, projects],
  );

  const handleFocusStart = useCallback(() => {
    setLeaving(true);
  }, []);

  const handleSelect = useCallback(
    (id: string) => {
      setLeaving(true);
      if (navTimer.current) clearTimeout(navTimer.current);
      // Hold briefly so the fade covers the hard route cut after the dolly.
      navTimer.current = setTimeout(() => {
        router.push(`/hackhive/archive/${year}/${id}`);
      }, 220);
    },
    [router, year],
  );

  return (
    <main className={styles.page} style={{ background: theme.background }}>
      <PageStyle css={MUSEUM_NAVBAR_CSS} />
      <YearRoomCanvas
        theme={theme}
        projects={projects}
        hoveredId={hoveredId}
        onHover={setHoveredId}
        onSelect={handleSelect}
        onFocusStart={handleFocusStart}
        paintPop={paintPop}
      />
      <div
        className={`${styles.leaveFade}${leaving ? ` ${styles.leaveFadeActive}` : ""}`}
        aria-hidden
      />
      <div className={styles.chrome}>
        <Link href="/hackhive/archive" className={styles.back} aria-label="Back to HackHive archive">
          <span aria-hidden="true">←</span> Back
        </Link>
        {hovered && <p className={styles.hoverName}>{hovered.title}</p>}
        <p className={styles.yearLabel}>{theme.label}</p>
        {paintPop.id !== "current" ? (
          <p className={styles.popLabel} aria-hidden>
            Pop mock: {paintPop.label}
          </p>
        ) : null}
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

      {/* Keyboard / screen-reader project list — visually hidden but tabbable. */}
      <nav className={styles.srProjectList} aria-label={`${theme.label} projects`}>
        <ul>
          {projects.map((project) => (
            <li key={project.id}>
              <Link href={`/hackhive/archive/${year}/${project.id}`}>{project.title}</Link>
            </li>
          ))}
        </ul>
      </nav>
    </main>
  );
}

export default function YearRoomExperience(props: {
  year: ArchiveYear;
  projects: HackHiveProject[];
}) {
  return (
    <Suspense fallback={<main className={styles.page} aria-hidden />}>
      <YearRoomExperienceInner {...props} />
    </Suspense>
  );
}
