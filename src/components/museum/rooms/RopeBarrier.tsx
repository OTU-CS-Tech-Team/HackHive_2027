"use client";

import { useEffect, useMemo } from "react";
import { Clone, disposeObjectMaterials, fitObject, recolorObject, useGLTF } from "./gltf";
import type { RoomTheme } from "./roomThemes";

const ROPE_URL = "/museum/rooms/brass-rope-barrier.glb";

type Props = {
  theme: RoomTheme;
  position?: [number, number, number];
  rotation?: [number, number, number];
  scale?: number;
};

/** Tevy brass rope barrier — fitted + recoloured for classic (black) rooms. */
export function RopeBarrier({ theme, position = [0, 0, 0.35], rotation = [0, 0, 0], scale = 0.85 }: Props) {
  const scene = useGLTF(ROPE_URL);
  const prepared = useMemo(() => {
    if (!scene) return null;
    const tinted = recolorObject(scene, { kind: "rope", mode: theme.rope === "black" ? "black" : "brass-red" });
    // ~1.05 unit tall barrier, then outer `scale` prop trims per placement.
    return fitObject(tinted, { targetHeight: 1.05, targetWidth: 1.6 });
  }, [scene, theme.rope]);

  useEffect(() => {
    return () => {
      if (prepared) disposeObjectMaterials(prepared);
    };
  }, [prepared]);

  if (!prepared) {
    return <CodedRopeFallback theme={theme} position={position} rotation={rotation} scale={scale} />;
  }
  return <Clone object={prepared} position={position} rotation={rotation} scale={scale} />;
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
