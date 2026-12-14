"use client";

/**
 * Reusable cutaway museum room for HackHive.
 * Camera-agnostic — parents own framing. Selection screen lerps hover lift.
 */

import { useFrame, useThree } from "@react-three/fiber";
import { useMemo, useRef, type ReactNode } from "react";
import { FrontSide, type Group } from "three";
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

/** World units for one cutaway cube — shared with selection-camera framing. */
export const ROOM_SIZE = 3.2;
const SIZE = ROOM_SIZE;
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
  const glowBase = theme.style === "modern" ? 0.4 : theme.style === "grand" ? 0.18 : 0.34;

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
        {/* Solid circular platform (Figma 23:4) + soft theme glow */}
        <mesh position={[0, -0.04, 0.15]} rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[2.45, 40]} />
          <meshStandardMaterial
            color={theme.style === "grand" ? "#141210" : theme.style === "classic" ? "#152038" : "#2e2e34"}
            roughness={0.6}
            metalness={0.12}
            flatShading
          />
        </mesh>
        {/* Keep 2024 marble readable — gold wash only as a small hover/accent disc */}
        <mesh position={[0, 0.02, 0.15]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={-1}>
          <circleGeometry args={[theme.style === "grand" ? 0.95 : 1.85, 32]} />
          <meshBasicMaterial
            color={theme.glow}
            transparent
            opacity={theme.style === "grand" ? glowIntensity * 0.55 : glowIntensity}
            depthWrite={false}
          />
        </mesh>

        <RoomShell
          theme={theme}
          year={year}
          onHover={onHover}
          onSelect={onSelect}
        />
        {theme.style !== "grand" ? (
          <FakeReflection
            color={theme.style === "modern" ? "#d8dee8" : "#fff4e0"}
            opacity={theme.style === "modern" ? 0.2 : 0.12}
          />
        ) : null}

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

function RoomShell({
  theme,
  year,
  onHover,
  onSelect,
}: {
  theme: RoomTheme;
  year?: MuseumYear;
  onHover?: (year: MuseumYear | null) => void;
  onSelect?: (year: MuseumYear) => void;
}) {
  const wall = theme.walls;
  const floor = theme.floor;
  const half = SIZE / 2;
  /** Inward-facing planes only — no backing boxes (those caused z-fighting). */
  const wallHeight = SIZE - 0.05;
  const wallY = wallHeight / 2 + 0.025;
  const hitHandlers =
    year != null
      ? {
          userData: { museumYear: year },
          onPointerOver: (event: { stopPropagation: () => void }) => {
            event.stopPropagation();
            document.body.style.cursor = "pointer";
            onHover?.(year);
          },
          onPointerOut: (event: { stopPropagation: () => void }) => {
            event.stopPropagation();
            document.body.style.cursor = "auto";
            onHover?.(null);
          },
          onClick: (event: { stopPropagation: () => void }) => {
            event.stopPropagation();
            onSelect?.(year);
          },
        }
      : {};

  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]} receiveShadow={false} {...hitHandlers}>
        <planeGeometry args={[SIZE, SIZE]} />
        <meshStandardMaterial
          color={floor}
          roughness={theme.style === "modern" ? 0.28 : theme.style === "grand" ? 0.72 : 0.55}
          metalness={theme.style === "modern" ? 0.28 : theme.style === "grand" ? 0.18 : 0.03}
          emissive={theme.style === "classic" ? "#efe2c8" : theme.style === "grand" ? "#1a1816" : "#9a9aa0"}
          emissiveIntensity={theme.style === "modern" ? 0.08 : theme.style === "grand" ? 0.04 : 0.16}
          flatShading
          side={FrontSide}
          polygonOffset
          polygonOffsetFactor={1}
          polygonOffsetUnits={1}
        />
      </mesh>
      {/* Back wall — faces into the room (+Z). Raised so the bottom clears the floor. */}
      <mesh position={[0, wallY, -half + 0.01]} {...hitHandlers}>
        <planeGeometry args={[SIZE, wallHeight]} />
        <meshStandardMaterial
          color={wall}
          roughness={0.75}
          metalness={0}
          emissive={wall}
          emissiveIntensity={0.22}
          flatShading
          side={FrontSide}
        />
      </mesh>
      {/* Left wall — faces into the room (+X). */}
      <mesh position={[-half + 0.01, wallY, 0]} rotation={[0, Math.PI / 2, 0]} {...hitHandlers}>
        <planeGeometry args={[SIZE, wallHeight]} />
        <meshStandardMaterial
          color={wall}
          roughness={0.75}
          metalness={0}
          emissive={wall}
          emissiveIntensity={0.22}
          flatShading
          side={FrontSide}
        />
      </mesh>
      <mesh position={[0, SIZE - 0.06, -half + 0.05]}>
        <boxGeometry args={[SIZE, 0.07, 0.08]} />
        <meshStandardMaterial color={theme.trim} metalness={0.4} roughness={0.35} flatShading />
      </mesh>
      <mesh position={[-half + 0.05, SIZE - 0.06, 0]}>
        <boxGeometry args={[0.08, 0.07, SIZE]} />
        <meshStandardMaterial color={theme.trim} metalness={0.4} roughness={0.35} flatShading />
      </mesh>
    </group>
  );
}

function GrandProps({ theme, compact }: { theme: RoomTheme; compact: boolean }) {
  return (
    <group>
      <Arch theme={theme} position={[-1.38, 0, 0.05]} rotation={[0, Math.PI / 2, 0]} />
      <Trophy theme={theme} position={[0.1, 0, -0.1]} />
      <RopeBarrier theme={theme} position={[0.1, 0, 0.55]} scale={0.7} />
      {!compact && <RopeBarrier theme={theme} position={[0.1, 0, -0.8]} rotation={[0, Math.PI / 2, 0]} scale={0.5} />}
      <Chandelier theme={theme} position={[0.15, 2.5, 0.05]} />
      <GlowBeam color={theme.glow} position={[0.15, 1.55, 0.05]} />
    </group>
  );
}

function ClassicProps({ theme, compact }: { theme: RoomTheme; compact: boolean }) {
  return (
    <group>
      <Bust theme={theme} position={[0.05, 0, -0.15]} />
      <RopeBarrier theme={theme} position={[0.05, 0, 0.5]} scale={0.75} />
      {!compact && <Banner theme={theme} position={[-1.4, 0.05, 0.55]} />}
      <Banner theme={theme} position={[-1.4, 0.05, -0.35]} />
      {!compact && <Banner theme={theme} position={[0.55, 0.05, -1.4]} />}
      <Sconce theme={theme} position={[-1.48, 1.55, 0.9]} />
      <Sconce theme={theme} position={[-0.85, 1.55, -1.48]} />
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
      <Pedestal color="#2a2a32" height={0.36} radius={0.14} position={[0.05, 0, -0.2]} />
      <mesh position={[0.05, 0.54, -0.2]}>
        <sphereGeometry args={[0.18, 10, 8]} />
        <meshStandardMaterial color="#e8eef5" metalness={0.55} roughness={0.22} emissive={theme.glow} emissiveIntensity={0.65} flatShading />
      </mesh>
      <mesh position={[-1.55, 1.05, -0.15]}>
        <boxGeometry args={[0.05, 1.9, 1.1]} />
        <meshStandardMaterial color="#0a0a0c" emissive={theme.glow} emissiveIntensity={0.2} flatShading />
      </mesh>
      <GlowBeam color={theme.glow} position={[0.05, 1.4, -0.2]} />
    </group>
  );
}
