"use client";

/**
 * Reusable cutaway museum room for HackHive.
 * Camera-agnostic — parents own framing. Selection screen lerps hover lift.
 */

import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef, type ReactNode } from "react";
import { DoubleSide, FrontSide, Quaternion, Vector3, type Group } from "three";
import { isoCubeHexCornerTuples } from "./roomHexMath";
import {
  Arch,
  Banner,
  FakeReflection,
  FramedPainting,
  GlassCase,
  GlowBeam,
  GrandStatue,
  ModernSculpture,
  Pedestal,
} from "./CodedProps";
import {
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
import {
  createContactAoTexture,
  createFloorRoughnessTexture,
  createFloorTexture,
  createPropShadowTexture,
  createWallTexture,
} from "./roomTextures";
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
        {/* Thick dark slate-navy hex frame — lifts cleanly with theme glow on hover. */}
        <RoomCubeOutline accent={lifted ? theme.glow : "#232c3e"} glow={lifted ? glowIntensity : 0} />
        <FakeReflection
          color={
            theme.style === "modern"
              ? "#dbe5f5"
              : theme.style === "grand"
                ? "#f5d384"
                : "#ffefd4"
          }
          opacity={(theme.style === "modern" ? 0.16 : theme.style === "grand" ? 0.15 : 0.14) + (lifted ? 0.08 : 0)}
        />
        <PropContactShadows compact={compact} style={theme.style} />

        <Bench theme={theme} position={[0, 0, 1.14]} compact={compact} />
        {!compact && <Plant theme={theme} position={[-1.08, 0, 1.06]} variant={0} />}
        <Plant theme={theme} position={[1.12, 0, -1.04]} variant={1} />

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
  const radius = active ? 0.062 : 0.058;
  const haloRadius = 0.095;
  const color = active ? accent : "#242e42";
  const order = active ? 6 : 2;
  return (
    <group>
      {active
        ? segments.map((seg) => (
            <mesh key={`halo-${seg.key}`} position={seg.mid} quaternion={seg.quat} renderOrder={order - 1}>
              <cylinderGeometry args={[haloRadius, haloRadius, seg.len, 14]} />
              <meshBasicMaterial
                color={color}
                toneMapped={false}
                transparent
                opacity={0.22}
                depthWrite={false}
              />
            </mesh>
          ))
        : null}
      {segments.map((seg) => (
        <mesh key={seg.key} position={seg.mid} quaternion={seg.quat} renderOrder={order}>
          <cylinderGeometry args={[radius, radius, seg.len, 14]} />
          {active ? (
            <meshBasicMaterial
              color={color}
              toneMapped={false}
              transparent
              opacity={0.96}
              depthWrite={false}
            />
          ) : (
            <meshStandardMaterial
              color={color}
              metalness={0.32}
              roughness={0.44}
              emissive="#1a2234"
              emissiveIntensity={0.55}
            />
          )}
        </mesh>
      ))}
      {corners.map((pt, i) => (
        <mesh key={`c-${i}`} position={pt} renderOrder={order}>
          <sphereGeometry args={[radius, 14, 12]} />
          {active ? (
            <meshBasicMaterial
              color={color}
              toneMapped={false}
              transparent
              opacity={0.96}
              depthWrite={false}
            />
          ) : (
            <meshStandardMaterial
              color={color}
              metalness={0.32}
              roughness={0.44}
              emissive="#1a2234"
              emissiveIntensity={0.55}
            />
          )}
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
  const half = SIZE / 2;
  /** Inward-facing planes only — no backing boxes (those caused z-fighting). */
  const wallHeight = SIZE - 0.04;
  const wallY = wallHeight / 2 + 0.02;
  /** Decorative only — selection hits use HexHitMesh. */
  const noRaycast = { raycast: () => null } as const;

  const textures = useMemo(() => {
    const wallMap = createWallTexture(theme.style);
    const floorMap = createFloorTexture(theme.style);
    const floorRough = createFloorRoughnessTexture(theme.style);
    const aoMap = createContactAoTexture();
    return { wallMap, floorMap, floorRough, aoMap };
  }, [theme.style]);

  useEffect(() => {
    return () => {
      textures.wallMap?.dispose();
      textures.floorMap?.dispose();
      textures.floorRough?.dispose();
      textures.aoMap?.dispose();
    };
  }, [textures]);

  const baseboardColor =
    theme.style === "grand"
      ? "#240a0e"
      : theme.style === "classic"
        ? "#141a28"
        : "#12141a";
  const pilasterColor =
    theme.style === "grand"
      ? "#320b12"
      : theme.style === "classic"
        ? "#1a2234"
        : "#1a1d24";
  const crownWoodColor =
    theme.style === "grand"
      ? "#2c0b11"
      : theme.style === "classic"
        ? "#171e2f"
        : "#181a21";
  const trackMetal = theme.style === "modern" ? "#262932" : "#221e1b";
  const spotBulbColor = theme.style === "modern" ? "#f5ecdc" : "#ffe2aa";

  return (
    <group>
      {/* Polished stone / marble floor */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]} receiveShadow={false} {...noRaycast}>
        <planeGeometry args={[SIZE, SIZE]} />
        <meshPhysicalMaterial
          color="#ffffff"
          map={textures.floorMap}
          roughnessMap={textures.floorRough}
          roughness={1}
          metalness={theme.style === "grand" ? 0.14 : theme.style === "modern" ? 0.16 : 0.06}
          clearcoat={0.68}
          clearcoatRoughness={theme.style === "classic" ? 0.22 : 0.15}
          reflectivity={0.85}
          emissive={theme.style === "classic" ? "#4a4034" : theme.style === "grand" ? "#1c1512" : "#1f2430"}
          emissiveIntensity={theme.style === "classic" ? 0.18 : 0.14}
          side={FrontSide}
          polygonOffset
          polygonOffsetFactor={1}
          polygonOffsetUnits={1}
        />
      </mesh>

      {/* Back wall — faces into the room (+Z) */}
      <mesh position={[0, wallY, -half + 0.01]} {...noRaycast}>
        <planeGeometry args={[SIZE, wallHeight]} />
        <meshStandardMaterial
          color="#ffffff"
          map={textures.wallMap}
          roughness={0.72}
          metalness={0.04}
          emissive={theme.walls}
          emissiveIntensity={0.28}
          side={FrontSide}
        />
      </mesh>

      {/* Left wall — faces into the room (+X) */}
      <mesh position={[-half + 0.01, wallY, 0]} rotation={[0, Math.PI / 2, 0]} {...noRaycast}>
        <planeGeometry args={[SIZE, wallHeight]} />
        <meshStandardMaterial
          color="#ffffff"
          map={textures.wallMap}
          roughness={0.72}
          metalness={0.04}
          emissive={theme.walls}
          emissiveIntensity={0.28}
          side={FrontSide}
        />
      </mesh>

      {/* Floor-to-wall contact shadow (fake AO strips along base of both walls) */}
      {textures.aoMap ? (
        <>
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.007, -half + 0.22]} {...noRaycast}>
            <planeGeometry args={[SIZE - 0.04, 0.42]} />
            <meshBasicMaterial map={textures.aoMap} transparent opacity={0.72} depthWrite={false} />
          </mesh>
          <mesh rotation={[-Math.PI / 2, 0, Math.PI / 2]} position={[-half + 0.22, 0.007, 0]} {...noRaycast}>
            <planeGeometry args={[SIZE - 0.04, 0.42]} />
            <meshBasicMaterial map={textures.aoMap} transparent opacity={0.72} depthWrite={false} />
          </mesh>
          {/* Back-left vertical corner crease AO */}
          <mesh position={[-half + 0.14, wallY, -half + 0.022]} rotation={[0, 0, Math.PI / 2]} {...noRaycast}>
            <planeGeometry args={[wallHeight, 0.24]} />
            <meshBasicMaterial map={textures.aoMap} transparent opacity={0.48} depthWrite={false} />
          </mesh>
          <mesh position={[-half + 0.022, wallY, -half + 0.14]} rotation={[0, Math.PI / 2, -Math.PI / 2]} {...noRaycast}>
            <planeGeometry args={[wallHeight, 0.24]} />
            <meshBasicMaterial map={textures.aoMap} transparent opacity={0.48} depthWrite={false} />
          </mesh>
        </>
      ) : null}

      {/* 3D Architectural Baseboards / Skirting + Metallic Cap Trim */}
      <mesh position={[0, 0.068, -half + 0.036]} {...noRaycast}>
        <boxGeometry args={[SIZE - 0.04, 0.136, 0.056]} />
        <meshStandardMaterial color={baseboardColor} roughness={0.48} metalness={0.12} />
      </mesh>
      <mesh position={[-half + 0.036, 0.068, 0]} {...noRaycast}>
        <boxGeometry args={[0.056, 0.136, SIZE - 0.04]} />
        <meshStandardMaterial color={baseboardColor} roughness={0.48} metalness={0.12} />
      </mesh>
      <mesh position={[0, 0.14, -half + 0.042]} {...noRaycast}>
        <boxGeometry args={[SIZE - 0.06, 0.018, 0.064]} />
        <meshStandardMaterial color={theme.trim} metalness={0.72} roughness={0.28} />
      </mesh>
      <mesh position={[-half + 0.042, 0.14, 0]} {...noRaycast}>
        <boxGeometry args={[0.064, 0.018, SIZE - 0.06]} />
        <meshStandardMaterial color={theme.trim} metalness={0.72} roughness={0.28} />
      </mesh>

      {/* 3D Stepped Crown Moulding along ceiling edge */}
      <mesh position={[0, SIZE - 0.065, -half + 0.052]} {...noRaycast}>
        <boxGeometry args={[SIZE - 0.06, 0.095, 0.088]} />
        <meshStandardMaterial color={crownWoodColor} roughness={0.46} metalness={0.12} />
      </mesh>
      <mesh position={[-half + 0.052, SIZE - 0.065, 0]} {...noRaycast}>
        <boxGeometry args={[0.088, 0.095, SIZE - 0.06]} />
        <meshStandardMaterial color={crownWoodColor} roughness={0.46} metalness={0.12} />
      </mesh>
      <mesh position={[0, SIZE - 0.12, -half + 0.044]} {...noRaycast}>
        <boxGeometry args={[SIZE - 0.08, 0.026, 0.065]} />
        <meshStandardMaterial
          color={theme.trim}
          metalness={0.8}
          roughness={0.24}
          emissive={theme.trim}
          emissiveIntensity={0.14}
        />
      </mesh>
      <mesh position={[-half + 0.044, SIZE - 0.12, 0]} {...noRaycast}>
        <boxGeometry args={[0.065, 0.026, SIZE - 0.08]} />
        <meshStandardMaterial
          color={theme.trim}
          metalness={0.8}
          roughness={0.24}
          emissive={theme.trim}
          emissiveIntensity={0.14}
        />
      </mesh>

      {/* 3D Architectural Corner & Edge Pilasters */}
      {(
        [
          [-half + 0.05, -half + 0.05],
          [-half + 0.045, half - 0.07],
          [half - 0.07, -half + 0.045],
        ] as [number, number][]
      ).map(([px, pz], idx) => (
        <group key={`pilaster-${idx}`} position={[px, 0, pz]}>
          <mesh position={[0, SIZE / 2, 0]} {...noRaycast}>
            <boxGeometry args={[0.095, SIZE - 0.12, 0.095]} />
            <meshStandardMaterial color={pilasterColor} roughness={0.55} metalness={0.08} />
          </mesh>
          <mesh position={[0, SIZE - 0.16, 0]} {...noRaycast}>
            <boxGeometry args={[0.118, 0.05, 0.118]} />
            <meshStandardMaterial color={theme.trim} metalness={0.75} roughness={0.26} />
          </mesh>
          <mesh position={[0, 0.11, 0]} {...noRaycast}>
            <boxGeometry args={[0.118, 0.16, 0.118]} />
            <meshStandardMaterial color={baseboardColor} roughness={0.45} metalness={0.15} />
          </mesh>
        </group>
      ))}

      {/* Row of small gallery track spotlights along the top of BOTH back walls */}
      <GalleryTrackRail
        position={[0, SIZE - 0.21, -half + 0.14]}
        rotation={[0, 0, 0]}
        metalColor={trackMetal}
        bulbColor={spotBulbColor}
      />
      <GalleryTrackRail
        position={[-half + 0.14, SIZE - 0.21, 0]}
        rotation={[0, Math.PI / 2, 0]}
        metalColor={trackMetal}
        bulbColor={spotBulbColor}
      />
    </group>
  );
}

/** Architectural ceiling track rail with three small angled gallery spotlight heads. */
function GalleryTrackRail({
  position,
  rotation,
  metalColor,
  bulbColor,
}: {
  position: [number, number, number];
  rotation: [number, number, number];
  metalColor: string;
  bulbColor: string;
}) {
  const noRaycast = { raycast: () => null } as const;
  return (
    <group position={position} rotation={rotation}>
      <mesh {...noRaycast}>
        <boxGeometry args={[2.56, 0.024, 0.026]} />
        <meshStandardMaterial color={metalColor} metalness={0.65} roughness={0.35} />
      </mesh>
      {([-0.92, 0, 0.92] as const).map((x) => (
        <group key={x} position={[x, -0.05, 0.025]} rotation={[0.48, 0, 0]}>
          <mesh {...noRaycast}>
            <cylinderGeometry args={[0.032, 0.04, 0.095, 10]} />
            <meshStandardMaterial color={metalColor} metalness={0.72} roughness={0.3} />
          </mesh>
          <mesh position={[0, -0.05, 0.012]} {...noRaycast}>
            <sphereGeometry args={[0.032, 10, 8]} />
            <meshStandardMaterial
              color={bulbColor}
              emissive={bulbColor}
              emissiveIntensity={1.9}
              toneMapped={false}
            />
          </mesh>
        </group>
      ))}
    </group>
  );
}

/** Soft grounded contact shadows beneath room furnishings so props sit firmly on polished stone. */
function PropContactShadows({ compact, style }: { compact: boolean; style: RoomTheme["style"] }) {
  const map = useMemo(() => createPropShadowTexture(), []);
  useEffect(() => () => map?.dispose(), [map]);
  if (!map) return null;
  const noRaycast = { raycast: () => null } as const;
  return (
    <group>
      {/* Center pedestal */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0.04, 0.008, -0.1]} {...noRaycast}>
        <planeGeometry args={[0.92, 0.92]} />
        <meshBasicMaterial map={map} transparent opacity={0.58} depthWrite={false} />
      </mesh>
      {/* Front bench */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.008, 1.14]} {...noRaycast}>
        <planeGeometry args={[compact ? 1.45 : 1.72, 0.72]} />
        <meshBasicMaterial map={map} transparent opacity={0.52} depthWrite={false} />
      </mesh>
      {/* Corner plants */}
      {!compact ? (
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[-1.08, 0.008, 1.06]} {...noRaycast}>
          <planeGeometry args={[0.78, 0.78]} />
          <meshBasicMaterial map={map} transparent opacity={0.46} depthWrite={false} />
        </mesh>
      ) : null}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[1.12, 0.008, -1.04]} {...noRaycast}>
        <planeGeometry args={[0.78, 0.78]} />
        <meshBasicMaterial map={map} transparent opacity={0.46} depthWrite={false} />
      </mesh>
      {style === "grand" ? (
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[1.2, 0.008, 0.38]} {...noRaycast}>
          <planeGeometry args={[0.82, 0.82]} />
          <meshBasicMaterial map={map} transparent opacity={0.55} depthWrite={false} />
        </mesh>
      ) : null}
      {style === "modern" ? (
        <>
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0.88, 0.008, 0.04]} {...noRaycast}>
            <planeGeometry args={[0.86, 0.72]} />
            <meshBasicMaterial map={map} transparent opacity={0.55} depthWrite={false} />
          </mesh>
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[-0.88, 0.008, -0.06]} {...noRaycast}>
            <planeGeometry args={[0.86, 0.72]} />
            <meshBasicMaterial map={map} transparent opacity={0.55} depthWrite={false} />
          </mesh>
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[1.08, 0.008, 1.04]} {...noRaycast}>
            <planeGeometry args={[0.76, 0.76]} />
            <meshBasicMaterial map={map} transparent opacity={0.55} depthWrite={false} />
          </mesh>
        </>
      ) : null}
    </group>
  );
}

function GrandProps({ theme, lifted }: { theme: RoomTheme; compact: boolean; lifted: boolean }) {
  return (
    <group>
      {/* Centered on back wall (−Z) between the two flanking paintings */}
      <Arch theme={theme} position={[0, 0, -1.44]} />
      <Trophy theme={theme} position={[0.04, 0, -0.1]} />
      <GrandStatue theme={theme} position={[1.2, 0, 0.38]} rotation={[0, Math.PI / 4, 0]} />
      <RopeBarrier theme={theme} position={[0.04, 0, 0.56]} scale={0.94} />
      <Chandelier theme={theme} position={[-1.08, 3.04, -1.08]} />
      <GlowBeam color="#ffd894" position={[0.04, 1.72, -0.1]} opacity={lifted ? 0.22 : 0.13} />
    </group>
  );
}

function ClassicProps({ theme, compact, lifted }: { theme: RoomTheme; compact: boolean; lifted: boolean }) {
  return (
    <group>
      <Bust theme={theme} position={[0.04, 0, -0.1]} />
      <RopeBarrier theme={theme} position={[0.04, 0, 0.56]} scale={0.94} />
      {/* Flush wall banners centered cleanly in the bays between each wall's paintings */}
      <Banner theme={theme} position={[-1.53, 0.78, 0]} rotation={[0, Math.PI / 2, 0]} />
      <Banner theme={theme} position={[0, 0.78, -1.53]} rotation={[0, 0, 0]} />
      {!compact && <Sconce theme={theme} position={[-1.49, 2.48, 0]} rotation={[0, Math.PI / 2, 0]} />}
      {!compact && <Sconce theme={theme} position={[0, 2.48, -1.49]} rotation={[0, 0, 0]} />}
      <GlowBeam color="#ffe6bd" position={[0.04, 1.74, -0.1]} opacity={lifted ? 0.2 : 0.12} />
    </group>
  );
}

function ModernProps({ theme, compact, lifted }: { theme: RoomTheme; compact: boolean; lifted: boolean }) {
  return (
    <group>
      <TrackLights theme={theme} compact={compact} />
      <GlassCase theme={theme} position={[0.88, 0, 0.04]} />
      <GlassCase theme={theme} position={[-0.88, 0, -0.06]} />
      <ModernSculpture position={[1.08, 0, 1.04]} rotation={[0, Math.PI / 4, 0]} />
      <Pedestal color="#22252e" height={0.66} radius={0.25} position={[0.04, 0, -0.14]} />
      <mesh position={[0.04, 0.99, -0.14]}>
        <sphereGeometry args={[0.32, 24, 18]} />
        <meshPhysicalMaterial
          color="#edf2fa"
          metalness={0.22}
          roughness={0.14}
          clearcoat={0.85}
          clearcoatRoughness={0.1}
          emissive="#dce8ff"
          emissiveIntensity={lifted ? 0.78 : 0.55}
        />
      </mesh>
      <GlowBeam color="#eef4ff" position={[0.04, 1.78, -0.14]} opacity={lifted ? 0.22 : 0.13} />
    </group>
  );
}
