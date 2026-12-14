"use client";

/**
 * GLB-backed museum props (Poly Pizza + tevy), meshopt-compressed under /public/museum/rooms.
 * Glass cases and neon light strips stay coded — see CodedProps.
 */

import { GlbProp, type Recolor } from "./gltf";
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
  frame2024: "/museum/rooms/frame-2024.glb",
  frame2026: "/museum/rooms/frame-2026.glb",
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
      targetHeight={compact ? 0.38 : 0.42}
      targetWidth={compact ? 1.15 : 1.55}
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
      targetHeight={0.55}
      recolor={recolor}
      fallback={<CodedPlant theme={theme} position={position} />}
    />
  );
}

export function PedestalModel({
  position = [0, 0, 0],
  targetHeight = 0.7,
  targetWidth,
  color = "#1a1a1e",
}: {
  position?: Vec3;
  targetHeight?: number;
  targetWidth?: number;
  color?: string;
}) {
  return (
    <GlbProp
      url={ASSETS.pedestal}
      position={position}
      targetHeight={targetHeight}
      targetWidth={targetWidth ?? targetHeight * 0.85}
      recolor={{ kind: "bench", color }}
      fallback={<CodedPedestal color={color} height={targetHeight} position={position} />}
    />
  );
}

export function Trophy({ theme, position }: { theme: RoomTheme; position: Vec3 }) {
  return (
    <group position={position}>
      <PedestalModel targetHeight={0.42} targetWidth={0.38} color="#1a1a1e" />
      <GlbProp
        url={ASSETS.trophy}
        position={[0, 0.42, 0]}
        targetHeight={0.38}
        recolor={{ kind: "gold" }}
        fallback={<CodedTrophy theme={theme} position={[0, -0.42, 0]} />}
      />
    </group>
  );
}

export function Bust({ theme, position }: { theme: RoomTheme; position: Vec3 }) {
  return (
    <group position={position}>
      <PedestalModel targetHeight={0.55} targetWidth={0.34} color="#15151a" />
      <GlbProp
        url={ASSETS.bust}
        position={[0, 0.55, 0]}
        targetHeight={0.48}
        fallback={<CodedBust theme={theme} position={[0, -0.55, 0]} />}
      />
    </group>
  );
}

export function Chandelier({ theme, position }: { theme: RoomTheme; position: Vec3 }) {
  return (
    <GlbProp
      url={ASSETS.chandelier}
      position={position}
      targetHeight={0.42}
      sitOnFloor={false}
      recolor={{ kind: "warmGold" }}
      fallback={<CodedChandelier theme={theme} position={position} />}
    />
  );
}

export function Arch({ theme, position, rotation }: { theme: RoomTheme; position: Vec3; rotation?: Vec3 }) {
  // Source arch is tiny (~26cm); scale up to a doorway that fits the cube.
  return (
    <GlbProp
      url={ASSETS.arch}
      position={position}
      rotation={rotation}
      targetHeight={2.05}
      recolor={{ kind: "gold" }}
      fallback={<CodedArch theme={theme} position={position} rotation={rotation} />}
    />
  );
}

export function Banner({ theme, position }: { theme: RoomTheme; position: Vec3 }) {
  return (
    <GlbProp
      url={ASSETS.banner}
      position={position}
      targetHeight={1.15}
      recolor={{ kind: "navy" }}
      fallback={<CodedBanner theme={theme} position={position} />}
    />
  );
}

export function Sconce({ theme, position }: { theme: RoomTheme; position: Vec3 }) {
  return (
    <group position={position}>
      <GlbProp
        url={ASSETS.sconce}
        targetHeight={0.28}
        sitOnFloor={false}
        recolor={{ kind: "gold" }}
        fallback={<CodedSconce theme={theme} position={[0, 0, 0]} />}
      />
      <pointLight color={theme.light} intensity={0.35} distance={2.6} decay={2} position={[0, -0.05, 0.12]} />
    </group>
  );
}

/** 2026 track of spotlight-2026 GLBs along a rail. */
export function TrackLights({ theme, compact }: { theme: RoomTheme; compact?: boolean }) {
  const count = compact ? 2 : 3;
  return (
    <group position={[0.15, 2.35, 0.15]}>
      <mesh rotation={[0, 0, Math.PI / 2]} position={[0, 0.02, 0]}>
        <cylinderGeometry args={[0.016, 0.016, 1.9, 5]} />
        <meshStandardMaterial color="#2a2a30" metalness={0.6} roughness={0.4} flatShading />
      </mesh>
      {Array.from({ length: count }, (_, i) => {
        const x = -0.55 + (i / Math.max(count - 1, 1)) * 1.1;
        return (
          <group key={i} position={[x, 0, 0]} rotation={[0.85, 0, 0]}>
            <GlbProp
              url={ASSETS.spotlight}
              targetHeight={0.22}
              sitOnFloor={false}
              fallback={
                <mesh>
                  <cylinderGeometry args={[0.04, 0.055, 0.12, 6]} />
                  <meshStandardMaterial color="#3a3a42" metalness={0.5} flatShading />
                </mesh>
              }
            />
            <spotLight
              color={theme.light}
              intensity={0.95}
              distance={4.5}
              angle={0.4}
              penumbra={0.55}
              position={[0, -0.12, 0.04]}
            />
          </group>
        );
      })}
    </group>
  );
}

export const FRAME_URLS = {
  gold: ASSETS.frame2024,
  bronze: ASSETS.frame2026,
} as const;
