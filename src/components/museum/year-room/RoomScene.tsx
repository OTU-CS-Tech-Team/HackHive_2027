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
import type { YearTheme } from "./themes";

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
    room.current.position.y = Math.sin(clock.elapsedTime * 0.4) * 0.025;
  });

  return (
    <>
      <fog attach="fog" args={["#070707", 28, 48]} />
      <ambientLight intensity={theme.ambient} />
      <directionalLight position={[10, 12, 8]} intensity={theme.sun} color="#fff4e0" castShadow={!lite} />
      <directionalLight position={[-4, 6, 10]} intensity={0.55} color="#cfe3ff" />
      <hemisphereLight args={["#ffe8c8", "#1a1210", 0.55]} />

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

      <OrbitRig enabled compact={lite} />
    </>
  );
}
