"use client";

/**
 * Reusable cutaway museum room for HackHive.
 *
 * Phase-2 teammates: import `MuseumRoom` with a `RoomTheme` + `paintings` list.
 * Orbit / zoom can wrap this group — the room itself stays still on the
 * selection screen. See `index.ts` for the public API surface.
 */

import { useMemo, type ReactNode } from "react";
import {
  Arch,
  Banner,
  Bench,
  Bust,
  Chandelier,
  Column,
  FakeReflection,
  FramedPainting,
  GlassCase,
  GlowBeam,
  LightStrip,
  Pedestal,
  Plant,
  Sconce,
  TrackLights,
  Trophy,
} from "./CodedProps";
import type { RoomPainting } from "./paintings";
import { RopeBarrier } from "./RopeBarrier";
import type { RoomTheme } from "./roomThemes";

export type MuseumRoomProps = {
  theme: RoomTheme;
  paintings: RoomPainting[];
  /** Lift on hover (selection screen). */
  lifted?: boolean;
  /** Drop non-essential props on phones. */
  compact?: boolean;
  /** Optional overlay (e.g. phase-2 hit targets). */
  children?: ReactNode;
  position?: [number, number, number];
  scale?: number;
};

const SIZE = 3.2;

/**
 * Cube-shaped dollhouse cutaway: floor + two back walls + themed props.
 * Camera-agnostic — parent scenes own orthographic / orbit cameras.
 */
export function MuseumRoom({
  theme,
  paintings,
  lifted = false,
  compact = false,
  children,
  position = [0, 0, 0],
  scale = 1,
}: MuseumRoomProps) {
  const y = lifted ? 0.18 : 0;
  const glowIntensity = lifted ? 0.55 : 0.22;

  const paintingSlots = useMemo(() => paintingLayouts(theme, paintings.length), [theme, paintings.length]);

  return (
    <group position={position} scale={scale}>
      <group position={[0, y, 0]}>
        {/* Soft year glow under the room */}
        <mesh position={[0, 0.01, 0.4]} rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[2.4, 24]} />
          <meshBasicMaterial color={theme.glow} transparent opacity={glowIntensity} depthWrite={false} />
        </mesh>

        <RoomShell theme={theme} />
        <FakeReflection
          color={theme.style === "grand" ? "#2a1a10" : theme.style === "modern" ? theme.light : "#fff8e8"}
          opacity={theme.style === "modern" ? 0.14 : 0.07}
        />

        <ambientLight intensity={0.35} color={theme.light} />
        <pointLight position={[1.2, 2.2, 1.4]} intensity={0.85} color={theme.light} distance={7} decay={2} />
        <pointLight position={[-0.8, 1.6, 0.6]} intensity={0.35} color={theme.glow} distance={5} decay={2} />

        <Bench theme={theme} compact={compact} />
        {!compact && <Plant theme={theme} position={[-1.25, 0, 1.35]} />}
        <Plant theme={theme} position={[1.3, 0, -0.85]} />

        {paintings.map((painting, index) => {
          const slot = paintingSlots[index];
          if (!slot) return null;
          return (
            <FramedPainting
              key={painting.id}
              theme={theme}
              painting={painting}
              position={slot.position}
              rotation={slot.rotation}
              scale={slot.scale}
            />
          );
        })}

        {theme.style === "grand" && <GrandProps theme={theme} compact={compact} />}
        {theme.style === "classic" && <ClassicProps theme={theme} compact={compact} />}
        {theme.style === "modern" && <ModernProps theme={theme} compact={compact} />}

        {children}
      </group>
    </group>
  );
}

function RoomShell({ theme }: { theme: RoomTheme }) {
  const wall = theme.walls;
  const floor = theme.floor;
  const half = SIZE / 2;

  return (
    <group>
      {/* Floor */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]}>
        <planeGeometry args={[SIZE, SIZE]} />
        <meshStandardMaterial color={floor} roughness={theme.style === "modern" ? 0.25 : 0.55} metalness={theme.style === "modern" ? 0.35 : 0.05} flatShading />
      </mesh>
      {/* Back wall (-Z) */}
      <mesh position={[0, half, -half]}>
        <planeGeometry args={[SIZE, SIZE]} />
        <meshStandardMaterial color={wall} roughness={0.7} flatShading />
      </mesh>
      {/* Left wall (-X) */}
      <mesh position={[-half, half, 0]} rotation={[0, Math.PI / 2, 0]}>
        <planeGeometry args={[SIZE, SIZE]} />
        <meshStandardMaterial color={wall} roughness={0.7} flatShading />
      </mesh>
      {/* Ceiling lip (thin, open feel) */}
      <mesh position={[0, SIZE - 0.05, -half + 0.05]}>
        <boxGeometry args={[SIZE, 0.08, 0.1]} />
        <meshStandardMaterial color={theme.trim} metalness={0.3} roughness={0.4} flatShading />
      </mesh>
      <mesh position={[-half + 0.05, SIZE - 0.05, 0]}>
        <boxGeometry args={[0.1, 0.08, SIZE]} />
        <meshStandardMaterial color={theme.trim} metalness={0.3} roughness={0.4} flatShading />
      </mesh>
      {/* Outer wall thickness edges */}
      <mesh position={[0, half, -half - 0.06]}>
        <boxGeometry args={[SIZE + 0.12, SIZE, 0.12]} />
        <meshStandardMaterial color="#0a0a0c" roughness={0.9} flatShading />
      </mesh>
      <mesh position={[-half - 0.06, half, 0]}>
        <boxGeometry args={[0.12, SIZE, SIZE + 0.12]} />
        <meshStandardMaterial color="#0a0a0c" roughness={0.9} flatShading />
      </mesh>
    </group>
  );
}

function GrandProps({ theme, compact }: { theme: RoomTheme; compact: boolean }) {
  return (
    <group>
      <Arch theme={theme} position={[-1.55, 0, 0.15]} rotation={[0, Math.PI / 2, 0]} />
      <Trophy theme={theme} position={[0.15, 0, -0.15]} />
      <RopeBarrier theme={theme} position={[0.15, 0, 0.55]} scale={0.75} />
      {!compact && <RopeBarrier theme={theme} position={[0.15, 0, -0.85]} rotation={[0, Math.PI / 2, 0]} scale={0.55} />}
      <Chandelier theme={theme} position={[0.2, 2.35, 0.1]} />
      {!compact && <Column theme={theme} position={[1.35, 0, -1.35]} />}
      <GlowBeam color={theme.glow} position={[0.2, 1.6, 0.1]} />
    </group>
  );
}

function ClassicProps({ theme, compact }: { theme: RoomTheme; compact: boolean }) {
  return (
    <group>
      <Bust theme={theme} position={[0.1, 0, -0.2]} />
      <RopeBarrier theme={theme} position={[0.1, 0, 0.5]} scale={0.8} />
      {!compact && <Banner theme={theme} position={[-1.52, 0.55, 0.6]} />}
      <Banner theme={theme} position={[-1.52, 0.55, -0.5]} />
      <Sconce theme={theme} position={[-1.52, 1.55, 0.95]} />
      <Sconce theme={theme} position={[-0.9, 1.55, -1.55]} />
      {!compact && <Pedestal color="#15151a" height={0.35} radius={0.18} position={[1.1, 0, 1.1]} />}
      {!compact && (
        <mesh position={[1.1, 0.48, 1.1]}>
          <torusGeometry args={[0.12, 0.04, 6, 10]} />
          <meshStandardMaterial color="#f0ebe0" flatShading />
        </mesh>
      )}
      <GlowBeam color={theme.glow} position={[0.1, 1.5, -0.2]} />
    </group>
  );
}

function ModernProps({ theme, compact }: { theme: RoomTheme; compact: boolean }) {
  return (
    <group>
      <TrackLights theme={theme} compact={compact} />
      <LightStrip color={theme.glow} position={[-1.55, 1.6, 0]} length={2.4} />
      <LightStrip color={theme.glow} position={[0, 1.6, -1.55]} rotation={[0, 0, Math.PI / 2]} length={2.4} />
      <GlassCase theme={theme} position={[1.05, 0, 0.15]} />
      {!compact && <GlassCase theme={theme} position={[-0.85, 0, 1.05]} />}
      <Pedestal color="#111114" height={0.55} radius={0.22} position={[0.05, 0, -0.25]} />
      <mesh position={[0.05, 0.78, -0.25]}>
        <sphereGeometry args={[0.2, 10, 8]} />
        <meshStandardMaterial color="#d8dee8" metalness={0.85} roughness={0.2} emissive={theme.glow} emissiveIntensity={0.2} flatShading />
      </mesh>
      {/* Thin modern arch silhouette */}
      <mesh position={[-1.55, 1.1, -0.2]}>
        <boxGeometry args={[0.06, 2.0, 1.2]} />
        <meshStandardMaterial color="#0a0a0c" emissive={theme.glow} emissiveIntensity={0.15} flatShading />
      </mesh>
      <GlowBeam color={theme.glow} position={[0.05, 1.5, -0.25]} />
    </group>
  );
}

function paintingLayouts(theme: RoomTheme, count: number) {
  // Banner + projects on the two visible walls.
  const back: Array<{ position: [number, number, number]; rotation: [number, number, number]; scale: number }> = [
    { position: [-0.85, 1.55, -1.55], rotation: [0, 0, 0], scale: 1 },
    { position: [0.35, 1.45, -1.55], rotation: [0, 0, 0], scale: 0.9 },
    { position: [1.25, 1.4, -1.55], rotation: [0, 0, 0], scale: 0.75 },
  ];
  const left: Array<{ position: [number, number, number]; rotation: [number, number, number]; scale: number }> = [
    { position: [-1.55, 1.5, 0.85], rotation: [0, Math.PI / 2, 0], scale: 0.95 },
    { position: [-1.55, 1.4, -0.15], rotation: [0, Math.PI / 2, 0], scale: 0.8 },
  ];
  if (theme.style === "modern") {
    return [
      { position: [-0.7, 1.55, -1.55] as [number, number, number], rotation: [0, 0, 0] as [number, number, number], scale: 0.95 },
      { position: [0.55, 1.5, -1.55] as [number, number, number], rotation: [0, 0, 0] as [number, number, number], scale: 0.85 },
      { position: [-1.55, 1.45, 0.55] as [number, number, number], rotation: [0, Math.PI / 2, 0] as [number, number, number], scale: 0.8 },
      { position: [-1.55, 1.4, -0.55] as [number, number, number], rotation: [0, Math.PI / 2, 0] as [number, number, number], scale: 0.75 },
    ].slice(0, count);
  }
  if (theme.style === "classic") {
    return [...back.slice(0, 2), ...left.slice(0, Math.max(0, count - 2))].slice(0, count);
  }
  return [...left.slice(0, 1), ...back.slice(0, Math.max(0, count - 1))].slice(0, count);
}
