"use client";

/**
 * GLB-backed museum props (Poly Pizza + tevy), meshopt-compressed under /public/museum/rooms.
 * Glass cases and neon light strips stay coded — see CodedProps.
 */

import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { SphereGeometry, type InstancedMesh } from "three";
import { composeMatrix } from "./geometryUtils";
import { GlbProp, InstancedGlb, type GlbInstanceTransform, type Recolor } from "./gltf";
import type { RoomTheme } from "./roomThemes";
import {
  Arch as CodedArch,
  Banner as CodedBanner,
  Bench as CodedBench,
  Bust as CodedBust,
  Chandelier as CodedChandelier,
  Pedestal as CodedPedestal,
  Plant as CodedPlant,
  Sconce as CodedSconce,
  Trophy as CodedTrophy,
} from "./CodedProps";

type Vec3 = [number, number, number];

const ASSETS = {
  trophy: "/museum/rooms/trophy.glb",
  pedestal: "/museum/rooms/pedestal.glb",
  chandelier: "/museum/rooms/chandelier.glb",
  arch: "/museum/rooms/arch.glb",
  bust: "/museum/rooms/bust.glb",
  sconce: "/museum/rooms/sconce.glb",
  banner: "/museum/rooms/banner.glb",
  bench: "/museum/rooms/bench-1.glb",
  plant1: "/museum/rooms/plant-1.glb",
  plant2: "/museum/rooms/plant-2.glb",
  plant3: "/museum/rooms/plant-3.glb",
  spotlight: "/museum/rooms/spotlight-2026.glb",
} as const;

export function Bench({ theme, position = [0, 0, 1.15], compact }: { theme: RoomTheme; position?: Vec3; compact?: boolean }) {
  const recolor: Recolor = { kind: "bench", color: theme.bench, trim: theme.trim };
  return (
    <GlbProp
      url={ASSETS.bench}
      position={position}
      targetHeight={compact ? 0.32 : 0.36}
      targetWidth={compact ? 0.95 : 1.15}
      recolor={recolor}
      fallback={<CodedBench theme={theme} position={position} compact={compact} />}
    />
  );
}

export function Plant({ theme, position, variant = 0 }: { theme: RoomTheme; position: Vec3; variant?: number }) {
  const url = [ASSETS.plant1, ASSETS.plant2, ASSETS.plant3][variant % 3];
  const recolor: Recolor = { kind: "plant", pot: theme.plantPot, foliage: theme.plantFoliage };
  return (
    <GlbProp
      url={url}
      position={position}
      targetHeight={0.5}
      recolor={recolor}
      fallback={<CodedPlant theme={theme} position={position} />}
    />
  );
}

/** Quaternius pedestal — keep marble look; fit to a small museum plinth. */
export function PedestalModel({
  position = [0, 0, 0],
  targetHeight = 0.42,
  targetWidth = 0.3,
}: {
  position?: Vec3;
  targetHeight?: number;
  targetWidth?: number;
}) {
  return (
    <GlbProp
      url={ASSETS.pedestal}
      position={position}
      targetHeight={targetHeight}
      targetWidth={targetWidth}
      recolor={{ kind: "marble" }}
      fallback={<CodedPedestal color="#b7ae9a" height={targetHeight} radius={targetWidth * 0.45} position={position} />}
    />
  );
}

export function Trophy({ theme, position }: { theme: RoomTheme; position: Vec3 }) {
  const pedestalH = 0.38;
  return (
    <group position={position}>
      <PedestalModel targetHeight={pedestalH} targetWidth={0.28} />
      <GlbProp
        url={ASSETS.trophy}
        position={[0, pedestalH, 0]}
        targetHeight={0.58}
        targetWidth={0.32}
        recolor={{ kind: "gold" }}
        fallback={<CodedTrophy theme={theme} position={[0, -pedestalH, 0]} />}
      />
    </group>
  );
}

export function Bust({ theme, position }: { theme: RoomTheme; position: Vec3 }) {
  const pedestalH = 0.4;
  return (
    <group position={position}>
      <PedestalModel targetHeight={pedestalH} targetWidth={0.26} />
      <GlbProp
        url={ASSETS.bust}
        position={[0, pedestalH, 0]}
        targetHeight={0.55}
        targetWidth={0.3}
        fallback={<CodedBust theme={theme} position={[0, -pedestalH, 0]} />}
      />
    </group>
  );
}

export function Chandelier({ theme, position }: { theme: RoomTheme; position: Vec3 }) {
  return (
    <GlbProp
      url={ASSETS.chandelier}
      position={position}
      targetHeight={0.4}
      sitOnFloor={false}
      recolor={{ kind: "warmGold" }}
      fallback={<CodedChandelier theme={theme} position={position} />}
    />
  );
}

/** Coded arch — the Poly Pizza GLB reads as a column at this angle; keep GLB in credits/assets. */
export function Arch({ theme, position, rotation }: { theme: RoomTheme; position: Vec3; rotation?: Vec3 }) {
  return <CodedArch theme={theme} position={position} rotation={rotation} />;
}

export function Banner({ theme, position }: { theme: RoomTheme; position: Vec3 }) {
  // Coded navy banners read clearly; GLB kept shipped for credits / year-room reuse.
  return <CodedBanner theme={theme} position={position} />;
}

export function SconceGroup({ theme, positions }: { theme: RoomTheme; positions: Vec3[] }) {
  const instances = useMemo<GlbInstanceTransform[]>(
    () => positions.map((position) => ({ position })),
    [positions],
  );
  const fallback = useMemo(
    () => (
      <group>
        {positions.map((pos, idx) => (
          <CodedSconce key={idx} theme={theme} position={pos} />
        ))}
      </group>
    ),
    [positions, theme],
  );
  return (
    <InstancedGlb
      url={ASSETS.sconce}
      instances={instances}
      targetHeight={0.26}
      sitOnFloor={false}
      recolor={{ kind: "gold" }}
      fallback={fallback}
    />
  );
}

export function Sconce({ theme, position }: { theme: RoomTheme; position: Vec3 }) {
  const positions = useMemo<Vec3[]>(() => [position], [position]);
  return <SconceGroup theme={theme} positions={positions} />;
}

/** 2026 track lights — instanced fixtures & bulbs, no live spotLights (avoids bleed). */
export function TrackLights({ compact }: { theme: RoomTheme; compact?: boolean }) {
  const count = compact ? 2 : 3;
  const bulbRef = useRef<InstancedMesh>(null);
  const bulbGeo = useMemo(() => new SphereGeometry(0.04, 6, 5), []);
  useEffect(() => () => bulbGeo.dispose(), [bulbGeo]);

  const { spotInstances, bulbMatrices } = useMemo(() => {
    const spots: GlbInstanceTransform[] = [];
    const bulbs: ReturnType<typeof composeMatrix>[] = [];
    for (let i = 0; i < count; i += 1) {
      const x = -0.5 + (i / Math.max(count - 1, 1)) * 1.0;
      spots.push({ position: [x, 0, 0], rotation: [0.9, 0, 0] });
      const groupMat = composeMatrix([x, 0, 0], [0.9, 0, 0]);
      const localBulb = composeMatrix([0, -0.12, 0.02]);
      bulbs.push(groupMat.multiply(localBulb));
    }
    return { spotInstances: spots, bulbMatrices: bulbs };
  }, [count]);

  useLayoutEffect(() => {
    const mesh = bulbRef.current;
    if (!mesh) return;
    for (let i = 0; i < bulbMatrices.length; i += 1) {
      mesh.setMatrixAt(i, bulbMatrices[i]);
    }
    mesh.instanceMatrix.needsUpdate = true;
  }, [bulbMatrices]);

  return (
    <group position={[0.1, 2.4, 0.1]}>
      <mesh rotation={[0, 0, Math.PI / 2]} raycast={() => null}>
        <cylinderGeometry args={[0.014, 0.014, 1.7, 5]} />
        <meshStandardMaterial color="#2a2a30" metalness={0.6} roughness={0.4} flatShading />
      </mesh>
      <InstancedGlb
        url={ASSETS.spotlight}
        instances={spotInstances}
        targetHeight={0.2}
        sitOnFloor={false}
        fallback={
          <group>
            {spotInstances.map((inst, idx) => (
              <mesh key={idx} position={inst.position} rotation={inst.rotation}>
                <cylinderGeometry args={[0.035, 0.05, 0.1, 6]} />
                <meshStandardMaterial color="#3a3a42" emissive="#e8eef5" emissiveIntensity={0.4} flatShading />
              </mesh>
            ))}
          </group>
        }
      />
      <instancedMesh ref={bulbRef} args={[bulbGeo, undefined, count]} raycast={() => null}>
        <meshStandardMaterial color="#f4f7fb" emissive="#e8eef5" emissiveIntensity={1.2} flatShading />
      </instancedMesh>
    </group>
  );
}
