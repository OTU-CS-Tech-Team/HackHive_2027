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

export function Arch({ theme, position, rotation }: { theme: RoomTheme; position: Vec3; rotation?: Vec3 }) {
  return (
    <GlbProp
      url={ASSETS.arch}
      position={position}
      rotation={rotation}
      targetHeight={1.85}
      targetWidth={1.3}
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
      targetHeight={1.0}
      targetWidth={0.55}
      recolor={{ kind: "navy" }}
      fallback={<CodedBanner theme={theme} position={position} />}
    />
  );
}

export function Sconce({ theme, position }: { theme: RoomTheme; position: Vec3 }) {
  return (
    <GlbProp
      url={ASSETS.sconce}
      position={position}
      targetHeight={0.26}
      sitOnFloor={false}
      recolor={{ kind: "gold" }}
      fallback={<CodedSconce theme={theme} position={position} />}
    />
  );
}

/** 2026 track lights — emissive fixtures, no live spotLights (avoids bleed). */
export function TrackLights({ compact }: { theme: RoomTheme; compact?: boolean }) {
  const count = compact ? 2 : 3;
  return (
    <group position={[0.1, 2.4, 0.1]}>
      <mesh rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.014, 0.014, 1.7, 5]} />
        <meshStandardMaterial color="#2a2a30" metalness={0.6} roughness={0.4} flatShading />
      </mesh>
      {Array.from({ length: count }, (_, i) => {
        const x = -0.5 + (i / Math.max(count - 1, 1)) * 1.0;
        return (
          <group key={i} position={[x, 0, 0]} rotation={[0.9, 0, 0]}>
            <GlbProp
              url={ASSETS.spotlight}
              targetHeight={0.2}
              sitOnFloor={false}
              fallback={
                <mesh>
                  <cylinderGeometry args={[0.035, 0.05, 0.1, 6]} />
                  <meshStandardMaterial color="#3a3a42" emissive="#e8eef5" emissiveIntensity={0.4} flatShading />
                </mesh>
              }
            />
            <mesh position={[0, -0.12, 0.02]}>
              <sphereGeometry args={[0.04, 6, 5]} />
              <meshStandardMaterial color="#f4f7fb" emissive="#e8eef5" emissiveIntensity={1.2} flatShading />
            </mesh>
          </group>
        );
      })}
    </group>
  );
}
