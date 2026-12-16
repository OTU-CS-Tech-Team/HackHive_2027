"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import type { Group } from "three";
import type { HackHiveProject } from "@/types/hackhive";
import { paintingSlotsFor, type PaintingSlot } from "./paintingLayout";
import OrbitRig, { type DollyRequest } from "./OrbitRig";
import type { PaintPopConfig } from "./paintingPop";
import { PAINT_POP_VARIANTS } from "./paintingPop";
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
  /** Fires when a painting focus dolly begins (for overlapping leave fade). */
  onFocusStart?: () => void;
  minDistance: number;
  maxDistance: number;
  lookTarget: [number, number, number];
  cameraPosition: [number, number, number];
  wideYaw?: boolean;
  animate: boolean;
  paintPop?: PaintPopConfig;
};

function standOffFor(slot: PaintingSlot): [number, number, number] {
  const [x, y, z] = slot.position;
  // Pull the camera ~1.55 units out from the wall toward the room interior.
  if (slot.wall === "left") return [x + 1.55, y, z];
  return [x, y, z + 1.55];
}

export default function RoomScene({
  theme,
  projects,
  lite,
  reducedMotion,
  hoveredId,
  onHover,
  onSelect,
  onFocusStart,
  minDistance,
  maxDistance,
  lookTarget,
  cameraPosition,
  wideYaw = false,
  animate,
  paintPop = PAINT_POP_VARIANTS.current,
}: RoomSceneProps) {
  const room = useRef<Group>(null);
  const slots = useMemo(
    () => paintingSlotsFor(theme.year, projects, { gapBoost: paintPop.gapBoost }),
    [theme.year, projects, paintPop.gapBoost],
  );
  const { invalidate } = useThree();
  const start = useRef<number>(0);
  const [dolly, setDolly] = useState<DollyRequest | null>(null);
  const navigating = useRef(false);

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

  const handleSelect = useCallback(
    (id: string) => {
      if (navigating.current) return;
      const slot = slots.find((entry) => entry.id === id);
      if (!slot) {
        onSelect(id);
        return;
      }
      if (reducedMotion) {
        navigating.current = true;
        onFocusStart?.();
        onSelect(id);
        return;
      }
      navigating.current = true;
      onFocusStart?.();
      setDolly({
        lookAt: slot.position,
        standOff: standOffFor(slot),
        onComplete: () => onSelect(id),
      });
    },
    [slots, reducedMotion, onSelect, onFocusStart],
  );

  return (
    <>
      <fog attach="fog" args={["#0c0c0c", 40, 62]} />
      <ambientLight intensity={theme.ambient * 1.12} />
      <hemisphereLight args={["#fff8ec", "#1c1410", 0.95]} />
      <directionalLight position={[8, 10, 6]} intensity={theme.sun * 0.92} color="#fff6e6" />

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
            onSelect={handleSelect}
            paintPop={paintPop}
          />
        ))}
      </group>

      <OrbitRig
        enabled={!dolly}
        minDistance={minDistance}
        maxDistance={maxDistance}
        lookTarget={lookTarget}
        cameraPosition={cameraPosition}
        wideYaw={wideYaw}
        dolly={dolly}
      />
    </>
  );
}
