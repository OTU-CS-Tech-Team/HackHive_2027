"use client";

/**
 * Reusable cutaway museum room for HackHive.
 * Camera-agnostic — parents own framing. Selection screen lerps hover lift.
 */

import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef, type ReactNode } from "react";
import {
  BoxGeometry,
  CylinderGeometry,
  DoubleSide,
  FrontSide,
  Matrix4,
  PlaneGeometry,
  Quaternion,
  Vector3,
  type Group,
} from "three";
import { composeMatrix, mergeStaticGeometries, type Vec3Tuple } from "./geometryUtils";
import { isoCubeHexCornerTuples } from "./roomHexMath";
import {
  BannerGroup,
  FakeReflection,
  GlassCaseGroup,
  GlowBeam,
  LightStripGroup,
  Pedestal,
  RoomPaintings,
} from "./CodedProps";
import {
  Arch,
  Bench,
  Bust,
  Chandelier,
  Plant,
  SconceGroup,
  TrackLights,
  Trophy,
} from "./ModelProps";
import { paintingLayouts, type RoomPainting } from "./paintings";
import { createIsoCubeHexGeometry, yearAtWorldPoint } from "./roomHex";
import { RopeBarrier, RopeBarrierGroup } from "./RopeBarrier";
import type { GlbInstanceTransform } from "./gltf";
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
    if (liftAmount.current === target) return;
    // Clamp delta after idle demand-mode pauses so hover lift eases smoothly.
    const dt = Math.min(delta, 0.05);
    const next = liftAmount.current + (target - liftAmount.current) * Math.min(1, dt * 8);
    if (Math.abs(next - target) > 0.002) {
      liftAmount.current = next;
      if (liftRef.current) liftRef.current.position.y = liftAmount.current;
      invalidate();
    } else {
      liftAmount.current = target;
      if (liftRef.current) liftRef.current.position.y = target;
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
        {theme.style !== "grand" ? (
          <FakeReflection
            color={theme.style === "modern" ? "#d8dee8" : "#fff4e0"}
            opacity={theme.style === "modern" ? 0.2 : 0.12}
          />
        ) : null}

        <Bench theme={theme} compact={compact} />
        {!compact && <Plant theme={theme} position={[-1.25, 0, 1.35]} variant={0} />}
        <Plant theme={theme} position={[1.3, 0, -0.85]} variant={1} />

        <RoomPaintings theme={theme} paintings={paintings} slots={slots} />

        {theme.style === "grand" && <GrandProps theme={theme} compact={compact} />}
        {theme.style === "classic" && <ClassicProps theme={theme} compact={compact} />}
        {theme.style === "modern" && <ModernProps theme={theme} compact={compact} />}

        {children}
      </group>
    </group>
  );
}

/**
 * Bevelled hex frame — 6 silhouette tubes merged into 1 static BufferGeometry
 * (~3–6 CSS px at selection framing). Near-black, slightly above the page
 * background so shared seams read as clean borders.
 */
function RoomCubeOutline({ accent, glow }: { accent: string; glow: number }) {
  const geometry = useMemo(() => {
    const corners = isoCubeHexCornerTuples(SIZE);
    const yAxis = new Vector3(0, 1, 0);
    /** ~4–5px at ~80–85% cluster fill on 1440-wide canvases. */
    const radius = 0.032;
    const parts = corners.map((a, i) => {
      const b = corners[(i + 1) % corners.length];
      const dir = new Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
      const len = dir.length() || 1;
      dir.multiplyScalar(1 / len);
      const quat = new Quaternion().setFromUnitVectors(yAxis, dir);
      const mid = new Vector3((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
      const matrix = new Matrix4().compose(mid, quat, new Vector3(1, 1, 1));
      return { geometry: new CylinderGeometry(radius, radius, len, 6), matrix };
    });
    const merged = mergeStaticGeometries(parts);
    for (const p of parts) p.geometry.dispose();
    return merged;
  }, []);
  useEffect(() => () => geometry.dispose(), [geometry]);

  const color = glow > 0 ? accent : "#3e3e44";
  return (
    <mesh geometry={geometry} renderOrder={2} raycast={() => null}>
      <meshBasicMaterial
        color={color}
        toneMapped={false}
        transparent={glow > 0}
        opacity={glow > 0 ? 0.7 + glow * 0.3 : 1}
        depthWrite={false}
      />
    </mesh>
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
  useEffect(() => () => geometry.dispose(), [geometry]);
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
  /** Decorative only — selection hits use HexHitMesh. */
  const noRaycast = { raycast: () => null } as const;

  const { wallsGeo, trimGeo } = useMemo(() => {
    const half = SIZE / 2;
    /** Inward-facing planes only — no backing boxes (those caused z-fighting). */
    const wallHeight = SIZE - 0.05;
    const wallY = wallHeight / 2 + 0.025;
    const wallPlane = new PlaneGeometry(SIZE, wallHeight);
    const wGeo = mergeStaticGeometries([
      { geometry: wallPlane, matrix: composeMatrix([0, wallY, -half + 0.01]) },
      { geometry: wallPlane, matrix: composeMatrix([-half + 0.01, wallY, 0], [0, Math.PI / 2, 0]) },
    ]);
    wallPlane.dispose();

    const backTrim = new BoxGeometry(SIZE, 0.07, 0.08);
    const leftTrim = new BoxGeometry(0.08, 0.07, SIZE);
    const tGeo = mergeStaticGeometries([
      { geometry: backTrim, matrix: composeMatrix([0, SIZE - 0.06, -half + 0.05]) },
      { geometry: leftTrim, matrix: composeMatrix([-half + 0.05, SIZE - 0.06, 0]) },
    ]);
    backTrim.dispose();
    leftTrim.dispose();
    return { wallsGeo: wGeo, trimGeo: tGeo };
  }, []);

  useEffect(
    () => () => {
      wallsGeo.dispose();
      trimGeo.dispose();
    },
    [wallsGeo, trimGeo],
  );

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
      {/* Back + left inward-facing walls merged into 1 draw call. */}
      <mesh geometry={wallsGeo} {...noRaycast}>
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
      {/* Top wall crown trims merged into 1 draw call. */}
      <mesh geometry={trimGeo} {...noRaycast}>
        <meshStandardMaterial color={theme.trim} metalness={0.4} roughness={0.35} flatShading />
      </mesh>
    </group>
  );
}

function GrandProps({ theme, compact }: { theme: RoomTheme; compact: boolean }) {
  const ropeInstances = useMemo<GlbInstanceTransform[]>(
    () =>
      compact
        ? [{ position: [0.1, 0, 0.55], scale: 0.7 }]
        : [
            { position: [0.1, 0, 0.55], scale: 0.7 },
            { position: [0.1, 0, -0.8], rotation: [0, Math.PI / 2, 0], scale: 0.5 },
          ],
    [compact],
  );
  return (
    <group>
      {/* Against the back wall (−Z); inset so both columns clear the corners */}
      <Arch theme={theme} position={[0, 0, -1.35]} />
      <Trophy theme={theme} position={[0.1, 0, -0.1]} />
      <RopeBarrierGroup theme={theme} instances={ropeInstances} />
      <Chandelier theme={theme} position={[0.15, 2.5, 0.05]} />
      <GlowBeam color={theme.glow} position={[0.15, 1.55, 0.05]} />
    </group>
  );
}

const CLASSIC_SCONCES: Vec3Tuple[] = [
  [-1.48, 1.55, 0.9],
  [-0.85, 1.55, -1.48],
];

function ClassicProps({ theme, compact }: { theme: RoomTheme; compact: boolean }) {
  const bannerPositions = useMemo<Vec3Tuple[]>(
    () =>
      compact
        ? [[-1.4, 0.05, -0.35]]
        : [
            [-1.4, 0.05, 0.55],
            [-1.4, 0.05, -0.35],
            [0.55, 0.05, -1.4],
          ],
    [compact],
  );
  return (
    <group>
      <Bust theme={theme} position={[0.05, 0, -0.15]} />
      <RopeBarrier theme={theme} position={[0.05, 0, 0.5]} scale={0.75} />
      <BannerGroup positions={bannerPositions} />
      <SconceGroup theme={theme} positions={CLASSIC_SCONCES} />
      <GlowBeam color={theme.glow} position={[0.05, 1.45, -0.15]} />
    </group>
  );
}

const MODERN_STRIPS: Array<{ position: Vec3Tuple; rotation?: Vec3Tuple; length?: number }> = [
  { position: [-1.55, 1.55, 0], length: 2.2 },
  { position: [0, 1.55, -1.55], rotation: [0, 0, Math.PI / 2], length: 2.2 },
];

function ModernProps({ theme, compact }: { theme: RoomTheme; compact: boolean }) {
  const casePositions = useMemo<Vec3Tuple[]>(
    () => (compact ? [[1.0, 0, 0.1]] : [[1.0, 0, 0.1], [-0.8, 0, 1.0]]),
    [compact],
  );
  return (
    <group>
      <TrackLights theme={theme} compact={compact} />
      <LightStripGroup color={theme.glow} strips={MODERN_STRIPS} />
      <GlassCaseGroup theme={theme} positions={casePositions} />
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
