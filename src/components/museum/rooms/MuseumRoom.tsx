"use client";

/**
 * Reusable cutaway museum room for HackHive.
 * Camera-agnostic — parents own framing. Selection screen lerps hover lift.
 */

import { useFrame, useThree } from "@react-three/fiber";
import { useMemo, useRef, type ReactNode } from "react";
import type { Group } from "three";
import {
  FakeReflection,
  FramedPainting,
  GlassCase,
  GlowBeam,
  LightStrip,
  Pedestal,
} from "./CodedProps";
import {
  Arch,
  Banner,
  Bench,
  Bust,
  Chandelier,
  Plant,
  Sconce,
  TrackLights,
  Trophy,
} from "./ModelProps";
import { paintingLayouts, type RoomPainting } from "./paintings";
import { RopeBarrier } from "./RopeBarrier";
import type { MuseumYear, RoomTheme } from "./roomThemes";

export type MuseumRoomProps = {
  theme: RoomTheme;
  paintings: RoomPainting[];
  /** Lift on hover (selection screen). */
  lifted?: boolean;
  /** Drop non-essential props on phones. */
  compact?: boolean;
  /** Optional overlay / year-route additions. */
  children?: ReactNode;
  position?: [number, number, number];
  scale?: number;
  /** Year tag for raycast hit testing. */
  year?: MuseumYear;
  onHover?: (year: MuseumYear | null) => void;
  onSelect?: (year: MuseumYear) => void;
};

const SIZE = 3.2;
const LIFT = 0.2;

/**
 * Cube-shaped dollhouse cutaway: floor + two back walls + themed props.
 */
export function MuseumRoom({
  theme,
  paintings,
  lifted = false,
  compact = false,
  children,
  position = [0, 0, 0],
  scale = 1,
  year,
  onHover,
  onSelect,
}: MuseumRoomProps) {
  const liftRef = useRef<Group>(null);
  const liftAmount = useRef(0);
  const { invalidate } = useThree();
  const slots = useMemo(() => paintingLayouts(theme, paintings.length), [theme, paintings.length]);
  const glowBase = theme.style === "modern" ? 0.38 : theme.style === "grand" ? 0.42 : 0.4;

  useFrame((_, delta) => {
    const target = lifted ? LIFT : 0;
    const next = liftAmount.current + (target - liftAmount.current) * Math.min(1, delta * 8);
    if (Math.abs(next - liftAmount.current) > 0.0005) {
      liftAmount.current = next;
      if (liftRef.current) liftRef.current.position.y = liftAmount.current;
      invalidate();
    } else if (liftRef.current) {
      liftAmount.current = target;
      liftRef.current.position.y = target;
    }
  });

  const glowIntensity = glowBase + (lifted ? 0.28 : 0);

  return (
    <group position={position} scale={scale}>
      <group ref={liftRef}>
        {/* Floor glow disc — gold / navy / silver per room */}
        <mesh position={[0, 0.02, 0.35]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={-1}>
          <circleGeometry args={[2.55, 32]} />
          <meshBasicMaterial color={theme.glow} transparent opacity={glowIntensity} depthWrite={false} />
        </mesh>

        <RoomShell theme={theme} />
        <FakeReflection
          color={theme.style === "grand" ? "#3a2218" : theme.style === "modern" ? "#d8dee8" : "#fff4e0"}
          opacity={theme.style === "modern" ? 0.18 : 0.1}
        />

        {/* Hit volume for pointer raycasts (selection screen). */}
        {year != null && (
          <mesh
            position={[0, SIZE / 2 - 0.05, 0.15]}
            userData={{ museumYear: year }}
            onPointerOver={(event) => {
              event.stopPropagation();
              document.body.style.cursor = "pointer";
              onHover?.(year);
            }}
            onPointerOut={(event) => {
              event.stopPropagation();
              document.body.style.cursor = "auto";
              onHover?.(null);
            }}
            onClick={(event) => {
              event.stopPropagation();
              onSelect?.(year);
            }}
          >
            <boxGeometry args={[SIZE * 0.82, SIZE * 0.82, SIZE * 0.82]} />
            <meshBasicMaterial transparent opacity={0} depthWrite={false} depthTest={false} />
          </mesh>
        )}

        <Bench theme={theme} compact={compact} />
        {!compact && <Plant theme={theme} position={[-1.25, 0, 1.35]} variant={0} />}
        <Plant theme={theme} position={[1.3, 0, -0.85]} variant={1} />

        {paintings.map((painting, index) => {
          const slot = slots[index];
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
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]} receiveShadow={false}>
        <planeGeometry args={[SIZE, SIZE]} />
        <meshStandardMaterial
          color={floor}
          roughness={theme.style === "modern" ? 0.25 : 0.5}
          metalness={theme.style === "modern" ? 0.35 : 0.04}
          emissive={theme.style === "classic" ? "#efe2c8" : "#000000"}
          emissiveIntensity={theme.style === "classic" ? 0.18 : 0}
          flatShading
        />
      </mesh>
      {/* Coloured walls only — no coplanar black boxes (z-fighting). */}
      <mesh position={[0, half, -half]}>
        <planeGeometry args={[SIZE, SIZE]} />
        <meshStandardMaterial color={wall} roughness={0.62} flatShading />
      </mesh>
      <mesh position={[-half, half, 0]} rotation={[0, Math.PI / 2, 0]}>
        <planeGeometry args={[SIZE, SIZE]} />
        <meshStandardMaterial color={wall} roughness={0.62} flatShading />
      </mesh>
      <mesh position={[0, SIZE - 0.05, -half + 0.04]}>
        <boxGeometry args={[SIZE, 0.08, 0.1]} />
        <meshStandardMaterial color={theme.trim} metalness={0.3} roughness={0.4} flatShading />
      </mesh>
      <mesh position={[-half + 0.04, SIZE - 0.05, 0]}>
        <boxGeometry args={[0.1, 0.08, SIZE]} />
        <meshStandardMaterial color={theme.trim} metalness={0.3} roughness={0.4} flatShading />
      </mesh>
    </group>
  );
}

function GrandProps({ theme, compact }: { theme: RoomTheme; compact: boolean }) {
  return (
    <group>
      <Arch theme={theme} position={[-1.45, 0, 0.2]} rotation={[0, Math.PI / 2, 0]} />
      <Trophy theme={theme} position={[0.1, 0, -0.1]} />
      <RopeBarrier theme={theme} position={[0.1, 0, 0.55]} scale={0.7} />
      {!compact && <RopeBarrier theme={theme} position={[0.1, 0, -0.8]} rotation={[0, Math.PI / 2, 0]} scale={0.5} />}
      <Chandelier theme={theme} position={[0.15, 2.5, 0.05]} />
      {!compact && <Pedestal color="#c9a227" height={0.5} radius={0.09} position={[1.25, 0, -1.25]} />}
      <GlowBeam color={theme.glow} position={[0.15, 1.55, 0.05]} />
    </group>
  );
}

function ClassicProps({ theme, compact }: { theme: RoomTheme; compact: boolean }) {
  return (
    <group>
      <Bust theme={theme} position={[0.05, 0, -0.15]} />
      <RopeBarrier theme={theme} position={[0.05, 0, 0.5]} scale={0.75} />
      {!compact && <Banner theme={theme} position={[-1.42, 0, 0.5]} />}
      <Banner theme={theme} position={[-1.42, 0, -0.4]} />
      <Sconce theme={theme} position={[-1.48, 1.55, 0.9]} />
      <Sconce theme={theme} position={[-0.85, 1.55, -1.48]} />
      {!compact && <Pedestal color="#15151a" height={0.32} radius={0.16} position={[1.05, 0, 1.05]} />}
      {!compact && (
        <mesh position={[1.05, 0.42, 1.05]}>
          <torusGeometry args={[0.1, 0.035, 6, 10]} />
          <meshStandardMaterial color="#f0ebe0" flatShading />
        </mesh>
      )}
      <GlowBeam color={theme.glow} position={[0.05, 1.45, -0.15]} />
    </group>
  );
}

function ModernProps({ theme, compact }: { theme: RoomTheme; compact: boolean }) {
  return (
    <group>
      <TrackLights theme={theme} compact={compact} />
      <LightStrip color={theme.glow} position={[-1.55, 1.55, 0]} length={2.2} />
      <LightStrip color={theme.glow} position={[0, 1.55, -1.55]} rotation={[0, 0, Math.PI / 2]} length={2.2} />
      <GlassCase theme={theme} position={[1.0, 0, 0.1]} />
      {!compact && <GlassCase theme={theme} position={[-0.8, 0, 1.0]} />}
      <Pedestal color="#111114" height={0.5} radius={0.2} position={[0.05, 0, -0.2]} />
      <mesh position={[0.05, 0.72, -0.2]}>
        <sphereGeometry args={[0.18, 10, 8]} />
        <meshStandardMaterial color="#d8dee8" metalness={0.85} roughness={0.2} emissive={theme.glow} emissiveIntensity={0.35} flatShading />
      </mesh>
      <mesh position={[-1.55, 1.05, -0.15]}>
        <boxGeometry args={[0.05, 1.9, 1.1]} />
        <meshStandardMaterial color="#0a0a0c" emissive={theme.glow} emissiveIntensity={0.2} flatShading />
      </mesh>
      <GlowBeam color={theme.glow} position={[0.05, 1.4, -0.2]} />
    </group>
  );
}
