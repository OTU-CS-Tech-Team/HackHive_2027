"use client";

import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import type { Group } from "three";
import type { HackHiveProject } from "@/types/hackhive";
import { paintingSlotsFor } from "./paintingLayout";
import OrbitRig from "./OrbitRig";
import ProjectPainting from "./ProjectPainting";
import RoomProps from "./RoomProps";
import RoomShell from "./RoomShell";
import { ROOM_SIZE, type YearTheme } from "./themes";

type RoomSceneProps = {
  theme: YearTheme;
  projects: HackHiveProject[];
  lite: boolean;
  reducedMotion: boolean;
  hoveredId: string | null;
  onHover: (id: string | null) => void;
  onSelect: (id: string) => void;
};

export default function RoomScene({
  theme,
  projects,
  lite,
  reducedMotion,
  hoveredId,
  onHover,
  onSelect,
}: RoomSceneProps) {
  const room = useRef<Group>(null);
  const slots = useMemo(() => paintingSlotsFor(theme.year, projects), [theme.year, projects]);

  useFrame(({ clock }) => {
    if (!room.current || reducedMotion) return;
    const t = clock.elapsedTime;
    room.current.position.y = Math.sin(t * 0.45) * 0.03;
  });

  return (
    <>
      <color attach="background" args={["#000000"]} />
      <fog attach="fog" args={["#050505", 16, 28]} />
      <ambientLight intensity={theme.year === 2026 ? 0.35 : 0.45} />
      <directionalLight
        position={[ROOM_SIZE * 1.2, WALL_LIGHT, ROOM_SIZE * 1.1]}
        intensity={theme.year === 2025 ? 1.4 : 1.1}
        color="#fff1d6"
        castShadow={!lite}
        shadow-mapSize-width={lite ? 512 : 1024}
        shadow-mapSize-height={lite ? 512 : 1024}
      />
      <hemisphereLight args={["#ffe8c8", "#1a1210", 0.35]} />

      <group ref={room}>
        <RoomShell theme={theme} lite={lite} />
        <RoomProps theme={theme} lite={lite} />
        {slots.map((slot) => (
          <ProjectPainting
            key={slot.id}
            slot={slot}
            theme={theme}
            hovered={hoveredId === slot.id}
            onHover={onHover}
            onSelect={onSelect}
          />
        ))}
      </group>

      {/* Reduced motion only kills the idle float; orbit/zoom stay available on demand. */}
      <OrbitRig enabled />
    </>
  );
}

const WALL_LIGHT = 8;
