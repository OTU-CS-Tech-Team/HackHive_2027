"use client";

import { Canvas } from "@react-three/fiber";
import Link from "next/link";
import { useMemo } from "react";
import type { ArchiveCollection } from "@/data/hackhive";
import { ClampedOrbit } from "./ClampedOrbit";
import { MuseumRoom } from "./MuseumRoom";
import { museumProjectHref, museumSelectionHref } from "./museumNav";
import { paintingsForYear, type RoomPainting } from "./paintings";
import { ROOM_THEMES, type MuseumYear } from "./roomThemes";
import styles from "./YearRoomView.module.css";

export type YearRoomViewProps = {
  year: MuseumYear;
  collections: ArchiveCollection[];
  compact: boolean;
  reducedMotion: boolean;
  onSelectPainting: (painting: RoomPainting) => void;
};

export default function YearRoomView({ year, collections, compact, reducedMotion, onSelectPainting }: YearRoomViewProps) {
  const theme = ROOM_THEMES[year];
  const paintings = useMemo(() => {
    const all = paintingsForYear(collections, year);
    return compact && all.length > 7 ? [all[0]!, ...all.slice(1, 7)] : all;
  }, [collections, year, compact]);
  const projects = paintings.filter((painting) => painting.kind === "project");
  const dpr = compact ? ([1, 1.25] as [number, number]) : ([1, 1.75] as [number, number]);

  return (
    <section
      className={styles.view}
      style={{ ["--year-glow" as string]: theme.glow, ["--year-accent" as string]: theme.accent }}
      aria-label={`${year} HackHive room`}
      data-reduced-motion={reducedMotion ? "true" : "false"}
    >
      <Link href={museumSelectionHref()} className={styles.back} replace>
        ← Back
      </Link>

      {reducedMotion ? (
        <StaticYearRoom year={year} />
      ) : (
        <div className={styles.stage}>
          <Canvas
            className={styles.canvas}
            dpr={dpr}
            camera={{ position: [5.4, 3.6, 5.4], fov: compact ? 42 : 38, near: 0.1, far: 80 }}
            gl={{ antialias: !compact, alpha: true, powerPreference: "high-performance" }}
            onCreated={({ camera, gl }) => {
              gl.setClearColor(0x000000, 0);
              camera.lookAt(0, 1.1, 0);
            }}
          >
            <color attach="background" args={["#2a2a2a"]} />
            <ambientLight intensity={0.45} />
            <directionalLight position={[5, 8, 3]} intensity={1} color="#fff6e0" />
            <MuseumRoom
              theme={theme}
              paintings={paintings}
              compact={compact}
              interactivePaintings
              onPaintingSelect={onSelectPainting}
              position={[0, -0.2, 0]}
              scale={1.15}
            />
            <ClampedOrbit enabled minDistance={compact ? 5 : 4.4} maxDistance={compact ? 10 : 11} />
          </Canvas>
        </div>
      )}

      <nav className={styles.paintingNav} aria-label={`${year} project paintings`}>
        <p className={styles.srOnly}>Project paintings. Activate a link to open the painting page.</p>
        <ul>
          {projects.map((painting) => (
            <li key={painting.id}>
              <Link href={museumProjectHref(year, painting.projectId ?? painting.id)}>
                {painting.title}
              </Link>
            </li>
          ))}
        </ul>
      </nav>

      <p className={styles.yearLabel}>{year} HackHive</p>
      <p className={styles.hint}>
        {reducedMotion ? "Choose a painting from the list to explore a project" : "Rotate or Zoom to explore the museum ↺"}
      </p>
    </section>
  );
}

function StaticYearRoom({ year }: { year: MuseumYear }) {
  const theme = ROOM_THEMES[year];
  return (
    <div
      className={styles.staticRoom}
      style={{
        ["--room-wall" as string]: theme.walls,
        ["--room-floor" as string]: theme.floor,
        ["--room-glow" as string]: theme.glow,
        ["--room-trim" as string]: theme.trim,
      }}
      aria-hidden="true"
    >
      <div className={styles.staticWallBack} />
      <div className={styles.staticWallLeft} />
      <div className={styles.staticFloor} />
      <p className={styles.staticYear}>{year}</p>
    </div>
  );
}
