"use client";

/**
 * Reusable cutaway museum room for HackHive.
 * Camera-agnostic — parents own framing. Selection screen lerps hover lift.
 */

import { useFrame, useThree } from "@react-three/fiber";
import { useMemo, useRef, type ReactNode } from "react";
import { DoubleSide, FrontSide, Quaternion, Vector3, type Group } from "three";
import { isoCubeHexCornerTuples } from "./roomHexMath";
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
import { createIsoCubeHexGeometry, yearAtWorldPoint } from "./roomHex";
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
        <RoomShell theme={theme} />
        {/* Hex silhouette hit target — not floor/wall AABBs (shared seams stay unambiguous). */}
        {year != null ? (
          <HexHitMesh year={year} onHover={onHover} onSelect={onSelect} />
        ) : null}
        {/* Thin cube outline — hex silhouette for honeycomb tiling (no floor discs). */}
        <RoomCubeOutline accent={lifted ? theme.glow : "#070708"} glow={lifted ? glowIntensity : 0} />
        <FakeReflection
          color={
            theme.style === "modern"
              ? "#e4ebf5"
              : theme.style === "grand"
                ? "#f0ca62"
                : "#fff4e0"
          }
          opacity={(theme.style === "modern" ? 0.18 : theme.style === "grand" ? 0.14 : 0.16) + (lifted ? 0.08 : 0)}
        />

        <Bench theme={theme} position={[0, 0, 1.18]} compact={compact} />
        {!compact && <Plant theme={theme} position={[-1.25, 0, 1.3]} variant={0} />}
        <Plant theme={theme} position={[1.28, 0, -0.92]} variant={1} />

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

        {theme.style === "grand" && <GrandProps theme={theme} compact={compact} lifted={lifted} />}
        {theme.style === "classic" && <ClassicProps theme={theme} compact={compact} lifted={lifted} />}
        {theme.style === "modern" && <ModernProps theme={theme} compact={compact} lifted={lifted} />}

        {children}
      </group>
    </group>
  );
}

/**
 * Bevelled hex frame — uniform tubes + corner miter spheres along all 6 silhouette
 * edges so every corner and shared seam reads with consistent thickness.
 */
function RoomCubeOutline({ accent, glow }: { accent: string; glow: number }) {
  const { corners, segments } = useMemo(() => {
    const pts = isoCubeHexCornerTuples(SIZE);
    const yAxis = new Vector3(0, 1, 0);
    const segs = pts.map((a, i) => {
      const b = pts[(i + 1) % pts.length];
      const dir = new Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
      const len = dir.length() || 1;
      dir.multiplyScalar(1 / len);
      const quat = new Quaternion().setFromUnitVectors(yAxis, dir);
      const mid: [number, number, number] = [
        (a[0] + b[0]) / 2,
        (a[1] + b[1]) / 2,
        (a[2] + b[2]) / 2,
      ];
      return { key: i, mid, len, quat };
    });
    return { corners: pts, segments: segs };
  }, []);
  const active = glow > 0;
  const radius = active ? 0.036 : 0.033;
  const haloRadius = 0.06;
  const color = active ? accent : "#43434a";
  const order = active ? 6 : 2;
  return (
    <group>
      {active
        ? segments.map((seg) => (
            <mesh key={`halo-${seg.key}`} position={seg.mid} quaternion={seg.quat} renderOrder={order - 1}>
              <cylinderGeometry args={[haloRadius, haloRadius, seg.len, 12]} />
              <meshBasicMaterial
                color={color}
                toneMapped={false}
                transparent
                opacity={0.24}
                depthWrite={false}
              />
            </mesh>
          ))
        : null}
      {segments.map((seg) => (
        <mesh key={seg.key} position={seg.mid} quaternion={seg.quat} renderOrder={order}>
          <cylinderGeometry args={[radius, radius, seg.len, 12]} />
          <meshBasicMaterial
            color={color}
            toneMapped={false}
            transparent={active}
            opacity={active ? 0.96 : 1}
            depthWrite={false}
          />
        </mesh>
      ))}
      {corners.map((pt, i) => (
        <mesh key={`c-${i}`} position={pt} renderOrder={order}>
          <sphereGeometry args={[radius, 12, 10]} />
          <meshBasicMaterial
            color={color}
            toneMapped={false}
            transparent={active}
            opacity={active ? 0.96 : 1}
            depthWrite={false}
          />
        </mesh>
      ))}
    </group>
  );
}

/** Invisible iso-hex mesh — sole selection raycast target for this room. */
function HexHitMesh({
  year,
  onHover,
  onSelect,
}: {
  year: MuseumYear;
  onHover?: (year: MuseumYear | null) => void;
  onSelect?: (year: MuseumYear) => void;
}) {
  const geometry = useMemo(() => createIsoCubeHexGeometry(SIZE), []);
  /** Nudge toward the iso camera so the silhouette wins over furniture depth. */
  const nudge = 0.14;
  return (
    <mesh
      geometry={geometry}
      position={[nudge, nudge, nudge]}
      userData={{ museumYear: year, museumHit: "hex" }}
      onPointerOver={(event) => {
        event.stopPropagation();
        document.body.style.cursor = "pointer";
        // Silhouettes overlap at shared walls — Voronoi-resolve like still hits.
        onHover?.(yearAtWorldPoint(event.point));
      }}
      onPointerMove={(event) => {
        event.stopPropagation();
        onHover?.(yearAtWorldPoint(event.point));
      }}
      onPointerOut={(event) => {
        event.stopPropagation();
        // Only clear when leaving the silhouette stack entirely.
        const stillOnHex = event.intersections.some(
          (hit) => (hit.object as { userData?: { museumHit?: string } }).userData?.museumHit === "hex",
        );
        if (!stillOnHex) {
          document.body.style.cursor = "auto";
          onHover?.(null);
        }
      }}
      onClick={(event) => {
        event.stopPropagation();
        onSelect?.(yearAtWorldPoint(event.point));
      }}
    >
      <meshBasicMaterial
        transparent
        opacity={0}
        depthWrite={false}
        side={DoubleSide}
        toneMapped={false}
      />
    </mesh>
  );
}

function RoomShell({ theme }: { theme: RoomTheme }) {
  const wall = theme.walls;
  const floor = theme.floor;
  const half = SIZE / 2;
  /** Inward-facing planes only — no backing boxes (those caused z-fighting). */
  const wallHeight = SIZE - 0.05;
  const wallY = wallHeight / 2 + 0.025;
  /** Decorative only — selection hits use HexHitMesh. */
  const noRaycast = { raycast: () => null } as const;

  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]} receiveShadow={false} {...noRaycast}>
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
      <mesh position={[0, wallY, -half + 0.01]} {...noRaycast}>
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
      <mesh position={[-half + 0.01, wallY, 0]} rotation={[0, Math.PI / 2, 0]} {...noRaycast}>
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
      <mesh position={[0, SIZE - 0.06, -half + 0.055]}>
        <boxGeometry args={[SIZE - 0.08, 0.07, 0.07]} />
        <meshStandardMaterial color={theme.trim} metalness={0.4} roughness={0.35} flatShading />
      </mesh>
      <mesh position={[-half + 0.055, SIZE - 0.06, 0]}>
        <boxGeometry args={[0.07, 0.07, SIZE - 0.08]} />
        <meshStandardMaterial color={theme.trim} metalness={0.4} roughness={0.35} flatShading />
      </mesh>
    </group>
  );
}

function GrandProps({ theme, lifted }: { theme: RoomTheme; compact: boolean; lifted: boolean }) {
  return (
    <group>
      {/* Centered on back wall (−Z) between the two flanking paintings */}
      <Arch theme={theme} position={[0, 0, -1.46]} />
      <Trophy theme={theme} position={[0.05, 0, -0.05]} />
      <RopeBarrier theme={theme} position={[0.05, 0, 0.58]} scale={0.72} />
      <Chandelier theme={theme} position={[-0.86, 3.06, -0.86]} />
      <GlowBeam color="#f2cf66" position={[0.05, 1.56, -0.05]} opacity={lifted ? 0.28 : 0.18} />
    </group>
  );
}

function ClassicProps({ theme, compact, lifted }: { theme: RoomTheme; compact: boolean; lifted: boolean }) {
  return (
    <group>
      <Bust theme={theme} position={[0.05, 0, -0.08]} />
      <RopeBarrier theme={theme} position={[0.05, 0, 0.56]} scale={0.72} />
      {/* Flush wall banners centered cleanly in the bays between each wall's paintings */}
      <Banner theme={theme} position={[-1.53, 0.86, 0]} rotation={[0, Math.PI / 2, 0]} />
      <Banner theme={theme} position={[0, 0.86, -1.53]} rotation={[0, 0, 0]} />
      {!compact && <Sconce theme={theme} position={[-1.5, 2.38, 0]} rotation={[0, Math.PI / 2, 0]} />}
      {!compact && <Sconce theme={theme} position={[0, 2.38, -1.5]} rotation={[0, 0, 0]} />}
      <GlowBeam color="#dce8ff" position={[0.05, 1.62, -0.08]} opacity={lifted ? 0.25 : 0.16} />
    </group>
  );
}

function ModernProps({ theme, compact, lifted }: { theme: RoomTheme; compact: boolean; lifted: boolean }) {
  return (
    <group>
      <TrackLights theme={theme} compact={compact} />
      {/* Architectural upper-wall gallery valance light strips — clear of all paintings */}
      <LightStrip color={theme.glow} position={[-1.54, 2.58, 0]} rotation={[Math.PI / 2, 0, 0]} length={2.55} />
      <LightStrip color={theme.glow} position={[0, 2.58, -1.54]} rotation={[0, 0, Math.PI / 2]} length={2.55} />
      <GlassCase theme={theme} position={[0.98, 0, -0.05]} />
      {!compact && <GlassCase theme={theme} position={[-0.98, 0, -0.05]} />}
      <Pedestal color="#262830" height={0.48} radius={0.18} position={[0.05, 0, -0.08]} />
      <mesh position={[0.05, 0.72, -0.08]}>
        <sphereGeometry args={[0.23, 18, 14]} />
        <meshStandardMaterial color="#eef3fa" metalness={0.48} roughness={0.2} emissive={theme.glow} emissiveIntensity={lifted ? 0.8 : 0.62} />
      </mesh>
      <GlowBeam color="#eef4ff" position={[0.05, 1.62, -0.08]} opacity={lifted ? 0.26 : 0.17} />
    </group>
  );
}
