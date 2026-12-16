"use client";

/**
 * Reusable cutaway museum room for HackHive.
 * Camera-agnostic — parents own framing. Selection screen lerps hover lift.
 */

import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useLayoutEffect, useMemo, useRef, type ReactNode } from "react";
import {
  DoubleSide,
  FrontSide,
  Object3D,
  Quaternion,
  Vector3,
  type Group,
  type InstancedMesh,
} from "three";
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
  createFloorReflectionTexture,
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

  // Kick demand-framedraws as soon as hover state flips (don't wait for the next pointer move).
  useEffect(() => {
    invalidate();
  }, [lifted, invalidate]);

  const glowIntensity = glowBase + (lifted ? 0.28 : 0);

  return (
    <group position={position} scale={scale}>
      {/*
        Hit mesh stays at the RESTING room position (outside liftRef).
        Lifting the hit plane with the room made bottom-edge hovers lose the mesh under the
        cursor → onPointerOut → drop → re-enter oscillation. Decorative props also must not
        raycast or they steal hits from the hex silhouette.
      */}
      {year != null ? (
        <HexHitMesh year={year} onHover={onHover} onSelect={onSelect} />
      ) : null}
      <group ref={liftRef}>
        <RoomShell theme={theme} lifted={lifted} />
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
          opacity={(theme.style === "modern" ? 0.17 : theme.style === "grand" ? 0.16 : 0.14) + (lifted ? 0.08 : 0)}
        />
        <PropContactShadows compact={compact} style={theme.style} />

        <Bench theme={theme} position={[0, 0, 1.28]} compact={compact} />
        {!compact && <Plant theme={theme} position={[-1.22, 0, 1.18]} variant={0} />}
        <Plant theme={theme} position={[1.24, 0, -1.18]} variant={1} />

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
  /** Decorative only — HexHitMesh owns all selection raycasts. */
  const noRaycast = { raycast: () => null } as const;
  return (
    <group>
      {active
        ? segments.map((seg) => (
            <mesh key={`halo-${seg.key}`} position={seg.mid} quaternion={seg.quat} renderOrder={order - 1} {...noRaycast}>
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
        <mesh key={seg.key} position={seg.mid} quaternion={seg.quat} renderOrder={order} {...noRaycast}>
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
        <mesh key={`c-${i}`} position={pt} renderOrder={order} {...noRaycast}>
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
  /**
   * Nudge toward the iso camera so the resting silhouette sits in front of furniture.
   * Slightly larger than the painted cube so the thick outline bevel is also hittable.
   */
  const nudge = 0.22;
  const isTouchNative = (nativeEvent: Event) =>
    "pointerType" in nativeEvent && (nativeEvent as PointerEvent).pointerType === "touch";
  return (
    <mesh
      geometry={geometry}
      position={[nudge, nudge, nudge]}
      scale={1.04}
      userData={{ museumYear: year, museumHit: "hex" }}
      onPointerOver={(event) => {
        event.stopPropagation();
        // Touch devices synthesize pointerover before click — never sticky-lift on touch.
        if (isTouchNative(event.nativeEvent)) return;
        document.body.style.cursor = "pointer";
        // Silhouettes overlap at shared walls — Voronoi-resolve like still hits.
        onHover?.(yearAtWorldPoint(event.point));
      }}
      onPointerMove={(event) => {
        event.stopPropagation();
        if (isTouchNative(event.nativeEvent)) return;
        onHover?.(yearAtWorldPoint(event.point));
      }}
      onPointerOut={(event) => {
        event.stopPropagation();
        if (isTouchNative(event.nativeEvent)) return;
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
        // Clicks/taps navigate; clear any hover so touch never leaves a room stuck up.
        if (isTouchNative(event.nativeEvent)) onHover?.(null);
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

function RoomShell({ theme, lifted }: { theme: RoomTheme; lifted: boolean }) {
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
    const floorReflect = createFloorReflectionTexture(theme.style);
    const aoMap = createContactAoTexture();
    return { wallMap, floorMap, floorRough, floorReflect, aoMap };
  }, [theme.style]);

  useEffect(() => {
    return () => {
      textures.wallMap?.dispose();
      textures.floorMap?.dispose();
      textures.floorRough?.dispose();
      textures.floorReflect?.dispose();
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
  const reflectionOpacity =
    (theme.style === "grand" ? 0.62 : theme.style === "modern" ? 0.66 : 0.48) + (lifted ? 0.1 : 0);

  return (
    <group>
      {/* Glossy polished stone / marble floor with procedural studio envMap sheen */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]} receiveShadow={false} {...noRaycast}>
        <planeGeometry args={[SIZE, SIZE]} />
        <meshPhysicalMaterial
          color="#ffffff"
          map={textures.floorMap}
          roughnessMap={textures.floorRough}
          roughness={1}
          metalness={theme.style === "grand" ? 0.18 : theme.style === "modern" ? 0.22 : 0.08}
          clearcoat={0.95}
          clearcoatRoughness={theme.style === "classic" ? 0.14 : 0.08}
          reflectivity={0.96}
          emissive={theme.style === "classic" ? "#4a4034" : theme.style === "grand" ? "#1c1512" : "#1f2430"}
          emissiveIntensity={theme.style === "classic" ? 0.16 : 0.12}
          side={FrontSide}
          polygonOffset
          polygonOffsetFactor={1}
          polygonOffsetUnits={1}
        />
      </mesh>

      {/* Soft fake mirrored reflections of wall bottoms, arch/paintings, and key vertical props */}
      {textures.floorReflect ? (
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.005, 0]} renderOrder={1} {...noRaycast}>
          <planeGeometry args={[SIZE - 0.04, SIZE - 0.04]} />
          <meshBasicMaterial
            map={textures.floorReflect}
            transparent
            opacity={reflectionOpacity}
            depthWrite={false}
          />
        </mesh>
      ) : null}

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

      {/* Rich multi-tier architectural crown entablature, frieze band, and year-specific trim */}
      <CrownEntablature theme={theme} crownWoodColor={crownWoodColor} />

      {/* 3D Architectural Corner & Edge Pilasters */}
      {(
        [
          [-half + 0.05, -half + 0.05],
          [-half + 0.045, half - 0.07],
          [half - 0.07, -half + 0.045],
        ] as [number, number][]
      ).map(([px, pz], idx) => (
        <group key={`pilaster-${idx}`} position={[px, 0, pz]}>
          <mesh position={[0, (SIZE - 0.36) / 2, 0]} {...noRaycast}>
            <boxGeometry args={[0.095, SIZE - 0.38, 0.095]} />
            <meshStandardMaterial color={pilasterColor} roughness={0.55} metalness={0.08} />
          </mesh>
          <mesh position={[0, SIZE - 0.39, 0]} {...noRaycast}>
            <boxGeometry args={[0.125, 0.055, 0.125]} />
            <meshStandardMaterial color={theme.trim} metalness={0.78} roughness={0.25} />
          </mesh>
          <mesh position={[0, 0.11, 0]} {...noRaycast}>
            <boxGeometry args={[0.118, 0.16, 0.118]} />
            <meshStandardMaterial color={baseboardColor} roughness={0.45} metalness={0.15} />
          </mesh>
        </group>
      ))}

      {/* Row of small gallery track spotlights along the top of BOTH back walls */}
      <GalleryTrackRail
        position={[0, SIZE - 0.4, -half + 0.17]}
        rotation={[0, 0, 0]}
        metalColor={trackMetal}
        bulbColor={spotBulbColor}
      />
      <GalleryTrackRail
        position={[-half + 0.17, SIZE - 0.4, 0]}
        rotation={[0, Math.PI / 2, 0]}
        metalColor={trackMetal}
        bulbColor={spotBulbColor}
      />
    </group>
  );
}

/**
 * Multi-tier architectural wall-top entablature along both back walls:
 * stepped cornice + recessed frieze band + lower architrave + year-specific accents
 * (gold dentils for 2024, cream dentils & bronze trim for 2025, brushed metal &
 * emissive shadow-cove light strip for 2026 — zero real Three.js lights).
 */
function CrownEntablature({ theme, crownWoodColor }: { theme: RoomTheme; crownWoodColor: string }) {
  const half = SIZE / 2;
  const noRaycast = { raycast: () => null } as const;
  const dentilRef = useRef<InstancedMesh>(null);
  const perWall = 14;
  const totalDentils = perWall * 2;
  const showDentils = theme.style === "grand" || theme.style === "classic";

  useLayoutEffect(() => {
    const mesh = dentilRef.current;
    if (!mesh || !showDentils) return;
    const dummy = new Object3D();
    const span = SIZE - 0.34;
    let idx = 0;
    // Back wall (-Z) dentil course
    for (let i = 0; i < perWall; i += 1) {
      const t = (i + 0.5) / perWall - 0.5;
      dummy.position.set(t * span, SIZE - 0.195, -half + 0.088);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      mesh.setMatrixAt(idx, dummy.matrix);
      idx += 1;
    }
    // Left wall (-X) dentil course
    for (let i = 0; i < perWall; i += 1) {
      const t = (i + 0.5) / perWall - 0.5;
      dummy.position.set(-half + 0.088, SIZE - 0.195, t * span);
      dummy.rotation.set(0, Math.PI / 2, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      mesh.setMatrixAt(idx, dummy.matrix);
      idx += 1;
    }
    mesh.instanceMatrix.needsUpdate = true;
  }, [half, showDentils]);

  const friezeColor =
    theme.style === "grand"
      ? "#2a080f"
      : theme.style === "classic"
        ? "#182339"
        : "#0d0f14";
  const upperAccent =
    theme.style === "grand"
      ? "#e2be56"
      : theme.style === "classic"
        ? "#e4dac4"
        : "#9aa5b6";
  const lowerAccent =
    theme.style === "grand"
      ? "#d5ad40"
      : theme.style === "classic"
        ? "#c39c52"
        : "#8f9aad";
  const upperMetal = theme.style === "classic" ? 0.14 : 0.84;
  const upperRough = theme.style === "classic" ? 0.42 : 0.22;
  const dentilColor = theme.style === "grand" ? "#e2be58" : "#e6dcc7";

  return (
    <group>
      {/* Tier 1: Wide projecting upper cornice fascia */}
      <mesh position={[0, SIZE - 0.09, -half + 0.072]} {...noRaycast}>
        <boxGeometry args={[SIZE - 0.04, 0.072, 0.132]} />
        <meshStandardMaterial color={crownWoodColor} roughness={0.44} metalness={0.14} />
      </mesh>
      <mesh position={[-half + 0.072, SIZE - 0.09, 0]} {...noRaycast}>
        <boxGeometry args={[0.132, 0.072, SIZE - 0.04]} />
        <meshStandardMaterial color={crownWoodColor} roughness={0.44} metalness={0.14} />
      </mesh>

      {/* Tier 2: Upper metallic/cream cornice step fillet */}
      <mesh position={[0, SIZE - 0.142, -half + 0.068]} {...noRaycast}>
        <boxGeometry args={[SIZE - 0.06, 0.032, 0.112]} />
        <meshStandardMaterial
          color={upperAccent}
          metalness={upperMetal}
          roughness={upperRough}
          emissive={upperAccent}
          emissiveIntensity={theme.style === "grand" ? 0.2 : 0.14}
        />
      </mesh>
      <mesh position={[-half + 0.068, SIZE - 0.142, 0]} {...noRaycast}>
        <boxGeometry args={[0.112, 0.032, SIZE - 0.06]} />
        <meshStandardMaterial
          color={upperAccent}
          metalness={upperMetal}
          roughness={upperRough}
          emissive={upperAccent}
          emissiveIntensity={theme.style === "grand" ? 0.2 : 0.14}
        />
      </mesh>

      {/* Tier 3: Recessed architectural frieze band */}
      <mesh position={[0, SIZE - 0.255, -half + 0.036]} {...noRaycast}>
        <boxGeometry args={[SIZE - 0.06, 0.165, 0.052]} />
        <meshStandardMaterial color={friezeColor} roughness={0.56} metalness={0.1} />
      </mesh>
      <mesh position={[-half + 0.036, SIZE - 0.255, 0]} {...noRaycast}>
        <boxGeometry args={[0.052, 0.165, SIZE - 0.06]} />
        <meshStandardMaterial color={friezeColor} roughness={0.56} metalness={0.1} />
      </mesh>

      {/* Dentil moulding course (single instancedMesh draw call for 2024 gold / 2025 cream) */}
      {showDentils ? (
        <instancedMesh ref={dentilRef} args={[undefined, undefined, totalDentils]} {...noRaycast}>
          <boxGeometry args={[0.088, 0.052, 0.058]} />
          <meshStandardMaterial
            color={dentilColor}
            metalness={theme.style === "grand" ? 0.85 : 0.12}
            roughness={theme.style === "grand" ? 0.22 : 0.42}
            emissive={dentilColor}
            emissiveIntensity={theme.style === "grand" ? 0.22 : 0.14}
          />
        </instancedMesh>
      ) : (
        /* 2026 Modern: recessed warm-cool architectural cove light strip (emissive only, no Three.js light) */
        <>
          <mesh position={[0, SIZE - 0.205, -half + 0.068]} {...noRaycast}>
            <boxGeometry args={[SIZE - 0.14, 0.022, 0.034]} />
            <meshStandardMaterial
              color="#eef4ff"
              emissive="#dce8ff"
              emissiveIntensity={1.15}
              toneMapped={false}
            />
          </mesh>
          <mesh position={[-half + 0.068, SIZE - 0.205, 0]} {...noRaycast}>
            <boxGeometry args={[0.034, 0.022, SIZE - 0.14]} />
            <meshStandardMaterial
              color="#eef4ff"
              emissive="#dce8ff"
              emissiveIntensity={1.15}
              toneMapped={false}
            />
          </mesh>
        </>
      )}

      {/* Tier 4: Lower architrave / picture-rail moulding capping the frieze */}
      <mesh position={[0, SIZE - 0.348, -half + 0.056]} {...noRaycast}>
        <boxGeometry args={[SIZE - 0.06, 0.034, 0.088]} />
        <meshStandardMaterial
          color={lowerAccent}
          metalness={0.8}
          roughness={0.24}
          emissive={lowerAccent}
          emissiveIntensity={0.16}
        />
      </mesh>
      <mesh position={[-half + 0.056, SIZE - 0.348, 0]} {...noRaycast}>
        <boxGeometry args={[0.088, 0.034, SIZE - 0.06]} />
        <meshStandardMaterial
          color={lowerAccent}
          metalness={0.8}
          roughness={0.24}
          emissive={lowerAccent}
          emissiveIntensity={0.16}
        />
      </mesh>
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
  const centerPos: [number, number, number] =
    style === "grand" ? [-0.1, 0.008, -0.18] : [0.04, 0.008, -0.12];
  return (
    <group>
      {/* Center pedestal */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={centerPos} {...noRaycast}>
        <planeGeometry args={[0.66, 0.66]} />
        <meshBasicMaterial map={map} transparent opacity={0.58} depthWrite={false} />
      </mesh>
      {/* Front bench */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.008, 1.28]} {...noRaycast}>
        <planeGeometry args={[compact ? 1.05 : 1.22, 0.52]} />
        <meshBasicMaterial map={map} transparent opacity={0.52} depthWrite={false} />
      </mesh>
      {/* Corner plants */}
      {!compact ? (
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[-1.22, 0.008, 1.18]} {...noRaycast}>
          <planeGeometry args={[0.56, 0.56]} />
          <meshBasicMaterial map={map} transparent opacity={0.46} depthWrite={false} />
        </mesh>
      ) : null}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[1.24, 0.008, -1.18]} {...noRaycast}>
        <planeGeometry args={[0.56, 0.56]} />
        <meshBasicMaterial map={map} transparent opacity={0.46} depthWrite={false} />
      </mesh>
      {style === "grand" ? (
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[1.28, 0.008, 0.22]} {...noRaycast}>
          <planeGeometry args={[0.58, 0.58]} />
          <meshBasicMaterial map={map} transparent opacity={0.55} depthWrite={false} />
        </mesh>
      ) : null}
      {style === "modern" ? (
        <>
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[1.12, 0.008, 0.08]} {...noRaycast}>
            <planeGeometry args={[0.62, 0.52]} />
            <meshBasicMaterial map={map} transparent opacity={0.55} depthWrite={false} />
          </mesh>
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[-1.12, 0.008, -0.08]} {...noRaycast}>
            <planeGeometry args={[0.62, 0.52]} />
            <meshBasicMaterial map={map} transparent opacity={0.55} depthWrite={false} />
          </mesh>
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[1.22, 0.008, 1.18]} {...noRaycast}>
            <planeGeometry args={[0.54, 0.54]} />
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
      <Arch theme={theme} position={[0, 0, -1.48]} />
      <Trophy theme={theme} position={[-0.1, 0, -0.18]} />
      <GrandStatue theme={theme} position={[1.28, 0, 0.22]} rotation={[0, Math.PI / 4, 0]} />
      <RopeBarrier theme={theme} position={[-0.1, 0, 0.34]} scale={0.68} />
      <Chandelier theme={theme} position={[-1.14, 3.04, -1.14]} />
      <GlowBeam color="#ffd894" position={[-0.1, 1.35, -0.18]} opacity={lifted ? 0.22 : 0.13} />
    </group>
  );
}

function ClassicProps({ theme, compact, lifted }: { theme: RoomTheme; compact: boolean; lifted: boolean }) {
  return (
    <group>
      <Bust theme={theme} position={[0.04, 0, -0.12]} />
      <RopeBarrier theme={theme} position={[0.04, 0, 0.42]} scale={0.68} />
      {/* Flush wall banners centered cleanly in the bays between each wall's paintings */}
      <Banner theme={theme} position={[-1.54, 0.62, 0]} rotation={[0, Math.PI / 2, 0]} />
      <Banner theme={theme} position={[0, 0.62, -1.54]} rotation={[0, 0, 0]} />
      {!compact && <Sconce theme={theme} position={[-1.5, 2.42, 0]} rotation={[0, Math.PI / 2, 0]} />}
      {!compact && <Sconce theme={theme} position={[0, 2.42, -1.5]} rotation={[0, 0, 0]} />}
      <GlowBeam color="#ffe6bd" position={[0.04, 1.35, -0.12]} opacity={lifted ? 0.2 : 0.12} />
    </group>
  );
}

function ModernProps({ theme, compact, lifted }: { theme: RoomTheme; compact: boolean; lifted: boolean }) {
  return (
    <group>
      <TrackLights theme={theme} compact={compact} />
      <GlassCase theme={theme} position={[1.12, 0, 0.08]} />
      <GlassCase theme={theme} position={[-1.12, 0, -0.08]} />
      <ModernSculpture position={[1.22, 0, 1.18]} rotation={[0, Math.PI / 4, 0]} />
      <Pedestal color="#22252e" height={0.48} radius={0.18} position={[0.04, 0, -0.14]} />
      <mesh position={[0.04, 0.72, -0.14]}>
        <sphereGeometry args={[0.23, 24, 18]} />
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
      <GlowBeam color="#eef4ff" position={[0.04, 1.35, -0.14]} opacity={lifted ? 0.22 : 0.13} />
    </group>
  );
}
