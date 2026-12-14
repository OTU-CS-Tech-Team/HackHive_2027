"use client";

import { useMemo } from "react";
import { InstancedGlb, type GlbInstanceTransform } from "./gltf";
import type { RoomTheme } from "./roomThemes";

const ROPE_URL = "/museum/rooms/brass-rope-barrier.glb";

type Props = {
  theme: RoomTheme;
  position?: [number, number, number];
  rotation?: [number, number, number];
  scale?: number;
};

/** GPU-instanced brass rope barriers (1 draw call per room regardless of count). */
export function RopeBarrierGroup({
  theme,
  instances,
}: {
  theme: RoomTheme;
  instances: GlbInstanceTransform[];
}) {
  const recolor = useMemo(
    () => ({ kind: "rope" as const, mode: (theme.rope === "black" ? "black" : "brass-red") as "black" | "brass-red" }),
    [theme.rope],
  );
  const fallback = useMemo(
    () => (
      <group>
        {instances.map((inst, idx) => (
          <CodedRopeFallback
            key={idx}
            theme={theme}
            position={inst.position ?? [0, 0, 0]}
            rotation={inst.rotation ?? [0, 0, 0]}
            scale={typeof inst.scale === "number" ? inst.scale : 1}
          />
        ))}
      </group>
    ),
    [instances, theme],
  );

  return (
    <InstancedGlb
      url={ROPE_URL}
      instances={instances}
      targetHeight={1.05}
      targetWidth={1.6}
      recolor={recolor}
      fallback={fallback}
    />
  );
}

/** Tevy brass rope barrier — fitted + recoloured for classic (black) rooms. */
export function RopeBarrier({ theme, position = [0, 0, 0.35], rotation = [0, 0, 0], scale = 0.85 }: Props) {
  const instances = useMemo<GlbInstanceTransform[]>(
    () => [{ position, rotation, scale }],
    [position, rotation, scale],
  );
  return <RopeBarrierGroup theme={theme} instances={instances} />;
}

function CodedRopeFallback({
  theme,
  position,
  rotation,
  scale,
}: {
  theme: RoomTheme;
  position: [number, number, number];
  rotation: [number, number, number];
  scale: number;
}) {
  const post = theme.rope === "black" ? "#2a2a30" : "#c9a227";
  const rope = theme.rope === "black" ? "#1a1a1e" : "#6b1520";
  return (
    <group position={position} rotation={rotation} scale={scale}>
      {([-0.7, 0.7] as const).map((x) => (
        <group key={x} position={[x, 0, 0]}>
          <mesh position={[0, 0.45, 0]}>
            <cylinderGeometry args={[0.04, 0.045, 0.9, 6]} />
            <meshStandardMaterial color={post} metalness={0.7} roughness={0.3} flatShading />
          </mesh>
          <mesh position={[0, 0.92, 0]}>
            <sphereGeometry args={[0.06, 6, 5]} />
            <meshStandardMaterial color={post} metalness={0.75} roughness={0.25} flatShading />
          </mesh>
        </group>
      ))}
      <mesh position={[0, 0.78, 0]} rotation={[0, 0, Math.PI / 2]}>
        <torusGeometry args={[0.7, 0.03, 5, 12, Math.PI]} />
        <meshStandardMaterial color={rope} roughness={0.85} flatShading />
      </mesh>
    </group>
  );
}
