"use client";

/**
 * GLB-backed museum props (Poly Pizza + tevy), meshopt-compressed under /public/museum/rooms.
 * Arch, wall banners, and glass cases stay coded — see CodedProps.
 */

import { GlbProp, type Recolor } from "./gltf";
import type { RoomTheme } from "./roomThemes";
import {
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
  bust: "/museum/rooms/bust.glb",
  sconce: "/museum/rooms/sconce.glb",
  bench: "/museum/rooms/bench-1.glb",
  plant1: "/museum/rooms/plant-1.glb",
  plant2: "/museum/rooms/plant-2.glb",
  plant3: "/museum/rooms/plant-3.glb",
  spotlight: "/museum/rooms/spotlight-2026.glb",
} as const;

export function Bench({ theme, position = [0, 0, 1.28], compact }: { theme: RoomTheme; position?: Vec3; compact?: boolean }) {
  const recolor: Recolor = { kind: "bench", color: theme.bench, trim: theme.trim };
  return (
    <GlbProp
      url={ASSETS.bench}
      position={position}
      targetHeight={compact ? 0.32 : 0.36}
      targetWidth={compact ? 0.92 : 1.06}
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
      targetHeight={0.52}
      recolor={recolor}
      fallback={<CodedPlant theme={theme} position={position} />}
    />
  );
}

/** Quaternius pedestal — keep marble look; fit to a slim museum plinth. */
export function PedestalModel({
  position = [0, 0, 0],
  targetHeight = 0.48,
  targetWidth = 0.36,
  recolor = { kind: "marble" } as Recolor,
}: {
  position?: Vec3;
  targetHeight?: number;
  targetWidth?: number;
  recolor?: Recolor;
}) {
  return (
    <GlbProp
      url={ASSETS.pedestal}
      position={position}
      targetHeight={targetHeight}
      targetWidth={targetWidth}
      recolor={recolor}
      fallback={<CodedPedestal color="#b7ae9a" height={targetHeight} radius={targetWidth * 0.45} position={position} />}
    />
  );
}

export function Trophy({ theme, position }: { theme: RoomTheme; position: Vec3 }) {
  const pedestalH = 0.48;
  return (
    <group position={position}>
      <PedestalModel targetHeight={pedestalH} targetWidth={0.36} />
      <GlbProp
        url={ASSETS.trophy}
        position={[0, pedestalH - 0.015, 0]}
        targetHeight={0.7}
        targetWidth={0.46}
        recolor={{ kind: "gold" }}
        fallback={<CodedTrophy theme={theme} position={[0, -pedestalH, 0]} />}
      />
    </group>
  );
}

export function Bust({ theme, position }: { theme: RoomTheme; position: Vec3 }) {
  const pedestalH = 0.5;
  return (
    <group position={position}>
      <PedestalModel targetHeight={pedestalH} targetWidth={0.38} recolor={{ kind: "navy" }} />
      <GlbProp
        url={ASSETS.bust}
        position={[0, pedestalH - 0.015, 0]}
        targetHeight={0.66}
        targetWidth={0.42}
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
      targetHeight={0.48}
      sitOnFloor={false}
      recolor={{ kind: "warmGold" }}
      fallback={<CodedChandelier theme={theme} position={position} />}
    />
  );
}

export function Sconce({
  theme,
  position,
  rotation,
}: {
  theme: RoomTheme;
  position: Vec3;
  rotation?: Vec3;
}) {
  return (
    <group position={position} rotation={rotation}>
      <GlbProp
        url={ASSETS.sconce}
        targetHeight={0.32}
        sitOnFloor={false}
        recolor={{ kind: "warmGold" }}
        fallback={<CodedSconce theme={theme} position={[0, 0, 0]} />}
      />
    </group>
  );
}

/** 2026 track lights — emissive fixtures, no live spotLights (avoids bleed). */
export function TrackLights({ compact }: { theme: RoomTheme; compact?: boolean }) {
  const count = compact ? 2 : 3;
  return (
    <group position={[-0.9, 2.94, -0.9]} rotation={[0, Math.PI / 4, 0]}>
      <mesh rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.018, 0.018, 1.2, 8]} />
        <meshStandardMaterial color="#a8b0be" emissive="#d8e2f0" emissiveIntensity={0.22} metalness={0.55} roughness={0.28} flatShading />
      </mesh>
      {Array.from({ length: count }, (_, i) => {
        const x = -0.38 + (i / Math.max(count - 1, 1)) * 0.76;
        return (
          <group key={i} position={[x, -0.05, 0]} rotation={[0.55, 0, 0]}>
            <GlbProp
              url={ASSETS.spotlight}
              targetHeight={0.18}
              sitOnFloor={false}
              fallback={
                <mesh>
                  <cylinderGeometry args={[0.036, 0.048, 0.1, 8]} />
                  <meshStandardMaterial color="#96a0b0" emissive="#e8eef5" emissiveIntensity={0.35} flatShading />
                </mesh>
              }
            />
            <mesh position={[0, -0.09, 0.02]}>
              <sphereGeometry args={[0.04, 8, 6]} />
              <meshStandardMaterial color="#f8fbff" emissive="#eef4ff" emissiveIntensity={1.6} flatShading />
            </mesh>
          </group>
        );
      })}
    </group>
  );
}
