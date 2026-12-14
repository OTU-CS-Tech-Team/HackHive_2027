"use client";

import { useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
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
  minDistance: number;
  maxDistance: number;
  animate: boolean;
};

export default function RoomScene({
  theme,
  projects,
  lite,
  reducedMotion,
  hoveredId,
  onHover,
  onSelect,
  minDistance,
  maxDistance,
  animate,
}: RoomSceneProps) {
  const room = useRef<Group>(null);
  const slots = useMemo(() => paintingSlotsFor(theme.year, projects), [theme.year, projects]);
  const { invalidate } = useThree();
  const start = useRef<number>(0);

  useEffect(() => {
    start.current = performance.now();
  }, []);

  const bobAccum = useRef(0);

  useFrame((_, delta) => {
    if (!room.current || reducedMotion || !animate) {
      if (room.current) room.current.position.y = 0;
      return;
    }
    // Subtle idle bob — throttle invalidation so we don't redraw every frame forever.
    bobAccum.current += delta;
    if (bobAccum.current < 1 / 24) return;
    bobAccum.current = 0;
    const t = (performance.now() - start.current) / 1000;
    room.current.position.y = Math.sin(t * 0.28) * 0.008;
    invalidate();
  });

  return (
    <>
      <fog attach="fog" args={["#0a0a0a", 36, 58]} />
      <ambientLight intensity={theme.ambient * 1.05} />
      <hemisphereLight args={["#fff6e8", "#1a1210", 0.85]} />
      <directionalLight position={[8, 10, 6]} intensity={theme.sun * 0.85} color="#fff4e0" />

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

      <OrbitRig enabled minDistance={minDistance} maxDistance={maxDistance} />
    </>
  );
}
