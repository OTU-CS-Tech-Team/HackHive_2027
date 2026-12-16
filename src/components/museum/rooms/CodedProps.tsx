"use client";

import { useEffect, useMemo, useState } from "react";
import {
  CanvasTexture,
  CatmullRomCurve3,
  DoubleSide,
  ExtrudeGeometry,
  LatheGeometry,
  LinearFilter,
  LinearMipmapLinearFilter,
  Shape,
  SRGBColorSpace,
  TextureLoader,
  TubeGeometry,
  Vector2,
  Vector3,
  type Texture,
} from "three";
import { GlbProp } from "./gltf";
import type { RoomPainting } from "./paintings";
import type { RoomTheme } from "./roomThemes";

type Vec3 = [number, number, number];

function mat(color: string, opts?: { emissive?: string; emissiveIntensity?: number; roughness?: number; metalness?: number; transparent?: boolean; opacity?: number; flat?: boolean }) {
  return {
    color,
    emissive: opts?.emissive,
    emissiveIntensity: opts?.emissiveIntensity ?? (opts?.emissive ? 0.55 : 0),
    roughness: opts?.roughness ?? 0.65,
    metalness: opts?.metalness ?? 0.05,
    transparent: opts?.transparent,
    opacity: opts?.opacity,
    flatShading: opts?.flat ?? true,
  };
}

export function Bench({ theme, position = [0, 0, 1.28] as Vec3, compact }: { theme: RoomTheme; position?: Vec3; compact?: boolean }) {
  const w = compact ? 0.92 : 1.06;
  return (
    <group position={position}>
      <mesh position={[0, 0.16, 0]} castShadow={false}>
        <boxGeometry args={[w, 0.09, 0.3]} />
        <meshStandardMaterial {...mat(theme.bench, { roughness: 0.85 })} />
      </mesh>
      <mesh position={[0, 0.07, 0]}>
        <boxGeometry args={[w * 0.92, 0.06, 0.06]} />
        <meshStandardMaterial {...mat(theme.trim, { metalness: 0.45, roughness: 0.35 })} />
      </mesh>
      {([-0.42, 0.42] as const).map((x) => (
        <mesh key={x} position={[x * (w / 1.06), 0.06, 0]}>
          <boxGeometry args={[0.06, 0.12, 0.26]} />
          <meshStandardMaterial {...mat(theme.trim, { metalness: 0.4, roughness: 0.4 })} />
        </mesh>
      ))}
    </group>
  );
}

export function Plant({ theme, position }: { theme: RoomTheme; position: Vec3 }) {
  return (
    <group position={position}>
      <mesh position={[0, 0.09, 0]}>
        <cylinderGeometry args={[0.1, 0.08, 0.18, 6]} />
        <meshStandardMaterial {...mat(theme.plantPot)} />
      </mesh>
      <mesh position={[0, 0.28, 0]}>
        <sphereGeometry args={[0.16, 7, 6]} />
        <meshStandardMaterial {...mat(theme.plantFoliage)} />
      </mesh>
      <mesh position={[0.09, 0.35, 0.04]}>
        <sphereGeometry args={[0.09, 6, 5]} />
        <meshStandardMaterial {...mat(theme.plantFoliage)} />
      </mesh>
    </group>
  );
}

export function Pedestal({ color = "#1a1a1e", height = 0.7, radius = 0.28, position = [0, 0, 0] as Vec3 }: { color?: string; height?: number; radius?: number; position?: Vec3 }) {
  return (
    <group position={position}>
      <mesh position={[0, 0.05, 0]}>
        <cylinderGeometry args={[radius * 1.15, radius * 1.2, 0.1, 8]} />
        <meshStandardMaterial {...mat(color, { roughness: 0.4, metalness: 0.15 })} />
      </mesh>
      <mesh position={[0, height / 2, 0]}>
        <cylinderGeometry args={[radius * 0.72, radius * 0.85, height, 8]} />
        <meshStandardMaterial {...mat(color, { roughness: 0.45 })} />
      </mesh>
      <mesh position={[0, height, 0]}>
        <cylinderGeometry args={[radius, radius * 0.95, 0.08, 8]} />
        <meshStandardMaterial {...mat(color, { roughness: 0.35, metalness: 0.2 })} />
      </mesh>
    </group>
  );
}

export function Trophy({ theme, position }: { theme: RoomTheme; position: Vec3 }) {
  return (
    <group position={position}>
      <Pedestal color="#1a1a1e" height={0.55} radius={0.26} />
      <mesh position={[0, 0.78, 0]}>
        <sphereGeometry args={[0.22, 10, 8]} />
        <meshStandardMaterial {...mat(theme.accent, { metalness: 0.85, roughness: 0.25, emissive: theme.glow, emissiveIntensity: 0.25 })} />
      </mesh>
      <mesh position={[0, 0.78, 0]} rotation={[Math.PI / 2.4, 0, 0.3]}>
        <torusGeometry args={[0.26, 0.02, 6, 16]} />
        <meshStandardMaterial {...mat(theme.trim, { metalness: 0.9, roughness: 0.2 })} />
      </mesh>
      <mesh position={[0, 0.78, 0]} rotation={[0.2, 0.6, Math.PI / 2]}>
        <torusGeometry args={[0.22, 0.015, 5, 14]} />
        <meshStandardMaterial {...mat(theme.trim, { metalness: 0.9, roughness: 0.2 })} />
      </mesh>
      <mesh position={[0, 1.05, 0]}>
        <cylinderGeometry args={[0.015, 0.015, 0.28, 5]} />
        <meshStandardMaterial {...mat(theme.trim, { metalness: 0.8 })} />
      </mesh>
    </group>
  );
}

export function Bust({ theme, position }: { theme: RoomTheme; position: Vec3 }) {
  return (
    <group position={position}>
      <Pedestal color="#15151a" height={0.85} radius={0.22} />
      <mesh position={[0, 1.05, 0]}>
        <boxGeometry args={[0.28, 0.18, 0.18]} />
        <meshStandardMaterial {...mat("#ece6dc")} />
      </mesh>
      <mesh position={[0, 1.28, 0]}>
        <sphereGeometry args={[0.16, 8, 7]} />
        <meshStandardMaterial {...mat("#f2ebe0")} />
      </mesh>
      <mesh position={[0, 1.18, 0.02]}>
        <boxGeometry args={[0.2, 0.08, 0.12]} />
        <meshStandardMaterial {...mat("#ebe3d6")} />
      </mesh>
      <mesh position={[0, 1.42, 0]}>
        <cylinderGeometry args={[0.02, 0.08, 0.06, 6]} />
        <meshStandardMaterial {...mat(theme.trim, { metalness: 0.5 })} />
      </mesh>
    </group>
  );
}

/**
 * 2024 Grand Hall pedestal statue — neoclassical ivory-marble winged figure
 * standing on a stepped dark oxblood-stone plinth with metallic gold trim.
 */
export function GrandStatue({
  theme,
  position,
  rotation,
}: {
  theme: RoomTheme;
  position: Vec3;
  rotation?: Vec3;
}) {
  const { bodyGeo, wingGeo } = useMemo(() => {
    const profile = [
      new Vector2(0.0, 0.0),
      new Vector2(0.145, 0.0),
      new Vector2(0.145, 0.042),
      new Vector2(0.116, 0.06),
      new Vector2(0.13, 0.13),
      new Vector2(0.108, 0.25),
      new Vector2(0.095, 0.34),
      new Vector2(0.072, 0.42),
      new Vector2(0.092, 0.49),
      new Vector2(0.132, 0.565),
      new Vector2(0.102, 0.615),
      new Vector2(0.042, 0.64),
      new Vector2(0.036, 0.685),
      new Vector2(0.0, 0.69),
    ];
    const body = new LatheGeometry(profile, 24);
    body.computeVertexNormals();

    // Swept neoclassical feathered wing profile (broad upper arch tapering gracefully down)
    const shape = new Shape();
    shape.moveTo(0, 0.02);
    shape.bezierCurveTo(0.1, 0.14, 0.26, 0.26, 0.34, 0.28);
    shape.bezierCurveTo(0.37, 0.25, 0.32, 0.14, 0.27, 0.04);
    shape.bezierCurveTo(0.22, -0.06, 0.17, -0.15, 0.12, -0.2);
    shape.bezierCurveTo(0.08, -0.16, 0.04, -0.08, 0, -0.03);
    shape.closePath();

    const wing = new ExtrudeGeometry(shape, {
      depth: 0.026,
      bevelEnabled: true,
      bevelThickness: 0.01,
      bevelSize: 0.008,
      bevelSegments: 2,
      curveSegments: 12,
    });
    wing.computeVertexNormals();
    return { bodyGeo: body, wingGeo: wing };
  }, []);

  useEffect(() => {
    return () => {
      bodyGeo.dispose();
      wingGeo.dispose();
    };
  }, [bodyGeo, wingGeo]);

  const pedBaseY = 0.56;
  return (
    <group position={position} rotation={rotation} scale={0.72}>
      {/* Stepped dark-burgundy architectural pedestal with gold mouldings */}
      <mesh position={[0, 0.042, 0]}>
        <boxGeometry args={[0.48, 0.084, 0.48]} />
        <meshStandardMaterial color="#1d1115" roughness={0.44} metalness={0.14} />
      </mesh>
      <mesh position={[0, 0.096, 0]}>
        <boxGeometry args={[0.42, 0.024, 0.42]} />
        <meshStandardMaterial color={theme.accent} metalness={0.84} roughness={0.24} />
      </mesh>
      <mesh position={[0, 0.295, 0]}>
        <boxGeometry args={[0.34, 0.375, 0.34]} />
        <meshStandardMaterial color="#27161c" roughness={0.5} metalness={0.1} />
      </mesh>
      <mesh position={[0, 0.498, 0]}>
        <boxGeometry args={[0.42, 0.03, 0.42]} />
        <meshStandardMaterial color={theme.accent} metalness={0.86} roughness={0.22} />
      </mesh>
      <mesh position={[0, 0.538, 0]}>
        <boxGeometry args={[0.46, 0.046, 0.46]} />
        <meshStandardMaterial color="#1e1317" roughness={0.38} metalness={0.16} />
      </mesh>

      {/* Draped neoclassical ivory marble figure */}
      <group position={[0, pedBaseY, 0]}>
        <mesh geometry={bodyGeo}>
          <meshStandardMaterial
            color="#e8dfd0"
            roughness={0.32}
            metalness={0.04}
            emissive="#453b2e"
            emissiveIntensity={0.11}
          />
        </mesh>
        {/* Diagonal classical toga drapery fold across torso */}
        <mesh position={[0, 0.49, 0.015]} rotation={[0.16, 0.12, 0.58]}>
          <torusGeometry args={[0.105, 0.022, 10, 22]} />
          <meshStandardMaterial
            color="#dfd5c4"
            roughness={0.36}
            metalness={0.04}
            emissive="#3f362a"
            emissiveIntensity={0.1}
          />
        </mesh>
        {/* Sculpted classical head */}
        <mesh position={[0, 0.74, 0.012]} scale={[0.9, 1.15, 0.94]}>
          <sphereGeometry args={[0.064, 16, 12]} />
          <meshStandardMaterial
            color="#ece3d4"
            roughness={0.3}
            metalness={0.04}
            emissive="#483e31"
            emissiveIntensity={0.11}
          />
        </mesh>
        {/* Sweeping neoclassical marble wings arched gracefully behind shoulders */}
        <mesh geometry={wingGeo} position={[0.055, 0.52, -0.05]} rotation={[-0.14, -0.58, 0.08]}>
          <meshStandardMaterial
            color="#e5dccd"
            roughness={0.34}
            metalness={0.04}
            emissive="#42382c"
            emissiveIntensity={0.1}
          />
        </mesh>
        <mesh
          geometry={wingGeo}
          position={[-0.055, 0.52, -0.05]}
          rotation={[-0.14, 0.58, -0.08]}
          scale={[-1, 1, 1]}
        >
          <meshStandardMaterial
            color="#e5dccd"
            roughness={0.34}
            metalness={0.04}
            emissive="#42382c"
            emissiveIntensity={0.1}
          />
        </mesh>
      </group>
    </group>
  );
}

/**
 * 2026 Modern Gallery pedestal sculpture — vertical twisting alabaster-silver
 * Mobius loop rising from a matte obsidian plinth with recessed metallic reveal.
 */
export function ModernSculpture({
  position,
  rotation,
}: {
  position: Vec3;
  rotation?: Vec3;
}) {
  const ribbonGeo = useMemo(() => {
    const pts: Vector3[] = [];
    const steps = 56;
    for (let i = 0; i < steps; i += 1) {
      const t = (i / steps) * Math.PI * 2;
      // Sculptural figure-8 vertical twist (lemniscate helix) rising cleanly off the plinth
      const x = Math.sin(2 * t) * 0.135;
      const y = 0.38 + Math.sin(t) * 0.34;
      const z = Math.cos(t) * 0.105;
      pts.push(new Vector3(x, y, z));
    }
    const curve = new CatmullRomCurve3(pts, true, "centripetal");
    const tube = new TubeGeometry(curve, 72, 0.042, 14, true);
    tube.computeVertexNormals();
    return tube;
  }, []);

  useEffect(() => () => ribbonGeo.dispose(), [ribbonGeo]);

  return (
    <group position={position} rotation={rotation} scale={0.72}>
      {/* Matte charcoal monolith pedestal with base bezel + recessed brushed-metal shadow reveal */}
      <mesh position={[0, 0.014, 0]}>
        <boxGeometry args={[0.42, 0.028, 0.42]} />
        <meshStandardMaterial color="#4e5668" metalness={0.74} roughness={0.3} />
      </mesh>
      <mesh position={[0, 0.23, 0]}>
        <boxGeometry args={[0.38, 0.42, 0.38]} />
        <meshStandardMaterial color="#171920" roughness={0.42} metalness={0.22} />
      </mesh>
      <mesh position={[0, 0.458, 0]}>
        <boxGeometry args={[0.34, 0.036, 0.34]} />
        <meshStandardMaterial
          color="#a3b0c4"
          metalness={0.86}
          roughness={0.22}
          emissive="#586986"
          emissiveIntensity={0.22}
        />
      </mesh>
      <mesh position={[0, 0.498, 0]}>
        <boxGeometry args={[0.4, 0.044, 0.4]} />
        <meshStandardMaterial color="#20242e" roughness={0.32} metalness={0.28} />
      </mesh>

      {/* Brushed steel mounting collar + soaring figure-8 twisted ribbon sculpture */}
      <mesh position={[0, 0.542, 0]}>
        <cylinderGeometry args={[0.095, 0.115, 0.045, 18]} />
        <meshStandardMaterial color="#7d8696" metalness={0.82} roughness={0.24} />
      </mesh>
      <mesh geometry={ribbonGeo} position={[0, 0.535, 0]}>
        <meshStandardMaterial
          color="#e4e9f2"
          metalness={0.44}
          roughness={0.16}
          emissive="#6d7e99"
          emissiveIntensity={0.18}
        />
      </mesh>
    </group>
  );
}

export function Chandelier({ theme, position }: { theme: RoomTheme; position: Vec3 }) {
  return (
    <group position={position}>
      <mesh position={[0, 0.35, 0]}>
        <cylinderGeometry args={[0.02, 0.02, 0.7, 5]} />
        <meshStandardMaterial {...mat(theme.trim, { metalness: 0.7 })} />
      </mesh>
      <mesh position={[0, 0, 0]}>
        <torusGeometry args={[0.28, 0.025, 6, 16]} />
        <meshStandardMaterial {...mat(theme.trim, { metalness: 0.75 })} />
      </mesh>
      {[0, 1, 2, 3, 4, 5].map((i) => {
        const a = (i / 6) * Math.PI * 2;
        return (
          <group key={i} position={[Math.cos(a) * 0.28, -0.12, Math.sin(a) * 0.28]}>
            <mesh>
              <cylinderGeometry args={[0.05, 0.07, 0.12, 6]} />
              <meshStandardMaterial {...mat(theme.accent, { emissive: theme.glow, emissiveIntensity: 0.85, roughness: 0.4 })} />
            </mesh>
          </group>
        );
      })}
    </group>
  );
}

/** Symmetric round arch: two columns + semicircular crown (against a wall). */
export function Arch({ theme, position, rotation }: { theme: RoomTheme; position: Vec3; rotation?: Vec3 }) {
  const radius = 0.28;
  const tube = 0.055;
  const columnH = 0.88;
  const trim = mat(theme.trim, { metalness: 0.78, roughness: 0.24, emissive: "#5a4212", emissiveIntensity: 0.14, flat: false });
  return (
    <group position={position} rotation={rotation}>
      <mesh position={[-radius, 0.042, 0.02]}>
        <cylinderGeometry args={[tube * 1.4, tube * 1.45, 0.085, 14]} />
        <meshStandardMaterial {...trim} />
      </mesh>
      <mesh position={[radius, 0.042, 0.02]}>
        <cylinderGeometry args={[tube * 1.4, tube * 1.45, 0.085, 14]} />
        <meshStandardMaterial {...trim} />
      </mesh>
      <mesh position={[-radius, columnH / 2, 0.02]}>
        <cylinderGeometry args={[tube, tube, columnH, 14]} />
        <meshStandardMaterial {...trim} />
      </mesh>
      <mesh position={[radius, columnH / 2, 0.02]}>
        <cylinderGeometry args={[tube, tube, columnH, 14]} />
        <meshStandardMaterial {...trim} />
      </mesh>
      <mesh position={[0, columnH, 0.02]} rotation={[0, 0, 0]}>
        <torusGeometry args={[radius, tube, 14, 36, Math.PI]} />
        <meshStandardMaterial {...trim} />
      </mesh>
      <mesh position={[0, columnH * 0.52, -0.02]}>
        <planeGeometry args={[radius * 1.82, columnH * 0.96]} />
        <meshStandardMaterial color="#14060a" emissive={theme.glow} emissiveIntensity={0.06} side={DoubleSide} />
      </mesh>
    </group>
  );
}

export function Banner({
  theme,
  position,
  rotation,
}: {
  theme: RoomTheme;
  position: Vec3;
  rotation?: Vec3;
}) {
  const cloth = "#121c33";
  const trim = "#e6dcc4";
  const gold = theme.accent;
  return (
    <group position={position} rotation={rotation} scale={0.72}>
      <mesh position={[0, 0.7, 0.03]}>
        <boxGeometry args={[0.42, 1.32, 0.04]} />
        <meshStandardMaterial
          color={cloth}
          emissive={cloth}
          emissiveIntensity={0.14}
          roughness={0.72}
          metalness={0.04}
          flatShading
        />
      </mesh>
      <mesh position={[0, 1.38, 0.038]}>
        <boxGeometry args={[0.5, 0.085, 0.075]} />
        <meshStandardMaterial {...mat(gold, { metalness: 0.7, roughness: 0.26 })} />
      </mesh>
      <mesh position={[-0.19, 0.7, 0.048]}>
        <boxGeometry args={[0.036, 1.32, 0.026]} />
        <meshStandardMaterial {...mat(trim, { metalness: 0.2, roughness: 0.5 })} />
      </mesh>
      <mesh position={[0.19, 0.7, 0.048]}>
        <boxGeometry args={[0.036, 1.32, 0.026]} />
        <meshStandardMaterial {...mat(trim, { metalness: 0.2, roughness: 0.5 })} />
      </mesh>
      <mesh position={[0, 1.1, 0.058]}>
        <boxGeometry args={[0.3, 0.06, 0.018]} />
        <meshStandardMaterial {...mat(gold, { metalness: 0.65, roughness: 0.28 })} />
      </mesh>
      <mesh position={[0, 0.74, 0.058]} rotation={[0, 0, Math.PI / 4]}>
        <boxGeometry args={[0.22, 0.22, 0.02]} />
        <meshStandardMaterial {...mat(trim, { emissive: trim, emissiveIntensity: 0.16 })} />
      </mesh>
      <mesh position={[0, 0.74, 0.068]} rotation={[0, 0, Math.PI / 4]}>
        <boxGeometry args={[0.11, 0.11, 0.018]} />
        <meshStandardMaterial {...mat(gold, { metalness: 0.7, roughness: 0.26 })} />
      </mesh>
      <mesh position={[0, 0.36, 0.058]}>
        <boxGeometry args={[0.26, 0.05, 0.018]} />
        <meshStandardMaterial {...mat(gold, { metalness: 0.65, roughness: 0.28 })} />
      </mesh>
      <mesh position={[0, 0.04, 0.03]} rotation={[0, 0, Math.PI / 4]}>
        <boxGeometry args={[0.24, 0.24, 0.035]} />
        <meshStandardMaterial color={cloth} emissive={cloth} emissiveIntensity={0.12} roughness={0.72} flatShading />
      </mesh>
    </group>
  );
}

export function Sconce({ theme, position }: { theme: RoomTheme; position: Vec3 }) {
  return (
    <group position={position}>
      <mesh>
        <boxGeometry args={[0.08, 0.18, 0.08]} />
        <meshStandardMaterial {...mat(theme.trim, { metalness: 0.55 })} />
      </mesh>
      <mesh position={[0, -0.12, 0.06]}>
        <sphereGeometry args={[0.07, 6, 5]} />
        <meshStandardMaterial {...mat(theme.accent, { emissive: theme.light, emissiveIntensity: 1.1, roughness: 0.35 })} />
      </mesh>
    </group>
  );
}

export function LightStrip({ color, position, rotation, length = 1.6 }: { color: string; position: Vec3; rotation?: Vec3; length?: number }) {
  return (
    <mesh position={position} rotation={rotation}>
      <boxGeometry args={[0.04, length, 0.04]} />
      <meshStandardMaterial color={color} emissive={color} emissiveIntensity={1.2} roughness={0.3} flatShading />
    </mesh>
  );
}

export function GlassCase({ theme, position }: { theme: RoomTheme; position: Vec3 }) {
  return (
    <group position={position} scale={0.72}>
      {/* Dark brushed-metal plinth base */}
      <mesh position={[0, 0.16, 0]}>
        <boxGeometry args={[0.56, 0.32, 0.44]} />
        <meshStandardMaterial {...mat("#262832", { metalness: 0.55, roughness: 0.32 })} />
      </mesh>
      {/* Frosted glass vitrine */}
      <mesh position={[0, 0.72, 0]}>
        <boxGeometry args={[0.5, 0.8, 0.38]} />
        <meshStandardMaterial
          color="#dce6f2"
          transparent
          opacity={0.34}
          roughness={0.08}
          metalness={0.12}
          emissive={theme.glow}
          emissiveIntensity={0.28}
          flatShading
        />
      </mesh>
      {([-0.24, 0.24] as const).map((x) =>
        ([-0.18, 0.18] as const).map((z) => (
          <mesh key={`post-${x}-${z}`} position={[x, 0.72, z]}>
            <boxGeometry args={[0.026, 0.8, 0.026]} />
            <meshStandardMaterial {...mat("#a8b2c0", { metalness: 0.65, roughness: 0.28 })} />
          </mesh>
        )),
      )}
      {/* Dark gunmetal cap + recessed warm-cool interior downlight */}
      <mesh position={[0, 1.15, 0]}>
        <boxGeometry args={[0.56, 0.065, 0.44]} />
        <meshStandardMaterial color="#20242e" metalness={0.72} roughness={0.26} />
      </mesh>
      <mesh position={[0, 1.11, 0]}>
        <boxGeometry args={[0.46, 0.018, 0.34]} />
        <meshStandardMaterial color="#e8f0ff" emissive="#dce8ff" emissiveIntensity={1.15} />
      </mesh>
      {/* Luminous exhibition artifact inside vitrine */}
      <mesh position={[0, 0.56, 0]} rotation={[0.45, 0.65, 0.2]}>
        <octahedronGeometry args={[0.16, 0]} />
        <meshStandardMaterial {...mat(theme.accent, { metalness: 0.75, roughness: 0.2, emissive: theme.glow, emissiveIntensity: 0.65 })} />
      </mesh>
    </group>
  );
}

function titleAccentPair(title: string, theme: RoomTheme): [string, string] {
  let hash = 0;
  for (let i = 0; i < title.length; i += 1) hash = (hash * 31 + title.charCodeAt(i)) | 0;
  const palettes: [string, string][] = [
    ["#1f4d3a", "#6ee7b7"],
    ["#5a2038", "#fbbf24"],
    ["#1d3557", "#93c5fd"],
    ["#3b2554", "#d8b4fe"],
  ];
  return palettes[Math.abs(hash) % palettes.length] ?? [theme.walls, theme.accent];
}

function paintingTexture(painting: RoomPainting, theme: RoomTheme) {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 640;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  const W = canvas.width;
  const H = canvas.height;

  if (painting.kind === "banner") {
    const grad = ctx.createLinearGradient(0, 0, 0, H);
    if (theme.style === "grand") {
      grad.addColorStop(0, "#9b1f32");
      grad.addColorStop(1, "#4c0d18");
    } else if (theme.style === "classic") {
      grad.addColorStop(0, "#274782");
      grad.addColorStop(1, "#11203f");
    } else {
      grad.addColorStop(0, "#252730");
      grad.addColorStop(1, "#0d0e13");
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    // Crisp double architectural border
    ctx.strokeStyle = theme.accent;
    ctx.lineWidth = 10;
    ctx.strokeRect(24, 24, W - 48, H - 48);
    ctx.lineWidth = 3;
    ctx.globalAlpha = 0.65;
    ctx.strokeRect(42, 42, W - 84, H - 84);
    ctx.globalAlpha = 1;

    // Top & bottom gold accent bars
    ctx.fillStyle = theme.accent;
    ctx.fillRect(104, 128, W - 208, 10);
    ctx.fillRect(136, 488, W - 272, 8);

    // Large high-contrast year numeral — readable at 360px phone widths
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "rgba(0,0,0,0.45)";
    ctx.font = "900 162px Georgia, 'Times New Roman', serif";
    ctx.fillText(String(theme.year), W / 2 + 4, 290 + 5);
    ctx.fillStyle = "#fff9ec";
    ctx.fillText(String(theme.year), W / 2, 290);

    // Clear HACKHIVE subtitle
    ctx.font = "700 48px ui-sans-serif, system-ui, sans-serif";
    ctx.fillStyle = theme.accent;
    ctx.fillText("HACKHIVE", W / 2, 412);
  } else {
    const [deep, bright] = titleAccentPair(painting.title, theme);
    const grad = ctx.createLinearGradient(0, 0, W, H);
    grad.addColorStop(0, deep);
    grad.addColorStop(1, "#121018");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    // Geometric exhibition motif
    ctx.save();
    ctx.globalAlpha = 0.28;
    ctx.fillStyle = bright;
    ctx.beginPath();
    ctx.arc(W / 2, 210, 120, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 0.85;
    ctx.strokeStyle = bright;
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.moveTo(W / 2, 126);
    ctx.lineTo(W / 2 + 84, 210);
    ctx.lineTo(W / 2, 294);
    ctx.lineTo(W / 2 - 84, 210);
    ctx.closePath();
    ctx.stroke();
    ctx.restore();

    // Inner museum border
    ctx.strokeStyle = theme.accent;
    ctx.lineWidth = 8;
    ctx.strokeRect(24, 24, W - 48, H - 48);

    // Bold readable project title
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#fff8eb";
    ctx.font = "800 68px ui-sans-serif, system-ui, sans-serif";
    wrapText(ctx, painting.title, W / 2, 412, W - 88, 78);

    // Year footer rule
    ctx.fillStyle = bright;
    ctx.fillRect(156, 536, W - 312, 6);
    ctx.font = "700 32px Georgia, serif";
    ctx.fillStyle = theme.accent;
    ctx.fillText(String(theme.year), W / 2, 578);
  }

  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.magFilter = LinearFilter;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

function wrapText(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, maxWidth: number, lineHeight: number) {
  const words = text.split(" ");
  let line = "";
  let yy = y;
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      ctx.fillText(line, x, yy);
      line = word;
      yy += lineHeight;
    } else {
      line = test;
    }
  }
  if (line) ctx.fillText(line, x, yy);
}

function usePaintingTexture(painting: RoomPainting, theme: RoomTheme): Texture | null {
  const [texture, setTexture] = useState<Texture | null>(null);
  useEffect(() => {
    if (typeof document === "undefined") return;
    let cancelled = false;
    let owned: Texture | null = null;
    const fallback = () => {
      if (cancelled) return;
      owned = paintingTexture(painting, theme);
      setTexture(owned);
    };
    if (!painting.thumbnail) {
      fallback();
      return () => {
        cancelled = true;
        owned?.dispose();
      };
    }
    const loader = new TextureLoader();
    loader.setCrossOrigin("anonymous");
    loader.load(
      painting.thumbnail,
      (map) => {
        if (cancelled) {
          map.dispose();
          return;
        }
        map.colorSpace = SRGBColorSpace;
        map.minFilter = LinearMipmapLinearFilter;
        map.magFilter = LinearFilter;
        map.anisotropy = 4;
        map.needsUpdate = true;
        owned = map;
        setTexture(map);
      },
      undefined,
      () => fallback(),
    );
    return () => {
      cancelled = true;
      owned?.dispose();
    };
  }, [painting, theme]);
  return texture;
}

export function FramedPainting({
  theme,
  painting,
  position,
  rotation,
  scale = 1,
}: {
  theme: RoomTheme;
  painting: RoomPainting;
  position: Vec3;
  rotation?: Vec3;
  scale?: number;
}) {
  const texture = usePaintingTexture(painting, theme);
  const modern = theme.style === "modern";
  const landscape = painting.aspect === "landscape";
  const frameColor = modern ? theme.trim : theme.accent;
  const thickness = modern ? 0.042 : painting.kind === "banner" ? 0.052 : 0.07;
  const depth = modern ? 0.072 : 0.078;
  const w = (landscape ? 1.08 : 0.7) * scale;
  const h = (landscape ? 0.74 : 0.9) * scale;
  const showPictureLight = painting.kind !== "banner";
  const fixtureMetal = modern ? "#8a7340" : "#d4af37";

  return (
    <group position={position} rotation={rotation}>
      {/* Mat board + artwork placed forward of decorative GLB backing so canvas is never occluded */}
      <mesh position={[0, 0, 0.044]}>
        <planeGeometry args={[w * 0.96, h * 0.96]} />
        <meshStandardMaterial color={modern ? "#1c1c20" : "#f6f0e4"} roughness={0.9} flatShading />
      </mesh>
      <mesh position={[0, 0, 0.054]}>
        <planeGeometry args={[w * 0.88, h * 0.88]} />
        {texture ? <meshBasicMaterial map={texture} /> : <meshStandardMaterial {...mat(theme.walls)} />}
      </mesh>
      {/* Sharp rectangular metallic frame rails (no rounded corners) */}
      <mesh position={[0, h / 2 + thickness / 2, 0.018]}>
        <boxGeometry args={[w + thickness * 2, thickness, depth]} />
        <meshStandardMaterial
          color={frameColor}
          metalness={0.82}
          roughness={0.22}
          emissive={modern ? "#382814" : "#5e4612"}
          emissiveIntensity={0.18}
        />
      </mesh>
      <mesh position={[0, -h / 2 - thickness / 2, 0.018]}>
        <boxGeometry args={[w + thickness * 2, thickness, depth]} />
        <meshStandardMaterial
          color={frameColor}
          metalness={0.82}
          roughness={0.22}
          emissive={modern ? "#382814" : "#5e4612"}
          emissiveIntensity={0.18}
        />
      </mesh>
      <mesh position={[-w / 2 - thickness / 2, 0, 0.018]}>
        <boxGeometry args={[thickness, h, depth]} />
        <meshStandardMaterial
          color={frameColor}
          metalness={0.82}
          roughness={0.22}
          emissive={modern ? "#382814" : "#5e4612"}
          emissiveIntensity={0.18}
        />
      </mesh>
      <mesh position={[w / 2 + thickness / 2, 0, 0.018]}>
        <boxGeometry args={[thickness, h, depth]} />
        <meshStandardMaterial
          color={frameColor}
          metalness={0.82}
          roughness={0.22}
          emissive={modern ? "#382814" : "#5e4612"}
          emissiveIntensity={0.18}
        />
      </mesh>
      {modern ? (
        <GlbProp
          url="/museum/rooms/frame-2026.glb"
          position={[0, 0, -0.012]}
          targetHeight={h * 1.06}
          sitOnFloor={false}
          recolor={{ kind: "bronze" }}
        />
      ) : painting.kind === "banner" ? (
        /* Ornate GLB only on small year plaques — full easel mesh sticks legs under large canvases. */
        <GlbProp
          url="/museum/rooms/frame-2024.glb"
          position={[0, 0, -0.004]}
          targetHeight={h * 1.08}
          sitOnFloor={false}
          localRotation={[Math.PI / 2, 0, 0]}
          recolor={{ kind: "gold" }}
        />
      ) : null}
      {/* Emissive picture light above the frame — no real Three.js lights / shadows */}
      {showPictureLight ? (
        <group position={[0, h / 2 + thickness + 0.045, 0.055]}>
          <mesh>
            <boxGeometry args={[Math.min(w * 0.58, w - 0.08), 0.03, 0.048]} />
            <meshStandardMaterial color={fixtureMetal} metalness={0.88} roughness={0.22} />
          </mesh>
          <mesh position={[0, -0.018, 0.006]}>
            <boxGeometry args={[Math.min(w * 0.5, w - 0.12), 0.014, 0.028]} />
            <meshBasicMaterial color="#ffe9b8" toneMapped={false} />
          </mesh>
          {/* Soft wash down the canvas (fake glow plane, not a light) */}
          <mesh position={[0, -h * 0.32, 0.07]} rotation={[0.22, 0, 0]}>
            <planeGeometry args={[w * 0.72, h * 0.42]} />
            <meshBasicMaterial color="#ffe6b8" transparent opacity={0.11} depthWrite={false} toneMapped={false} />
          </mesh>
        </group>
      ) : null}
    </group>
  );
}

function createRadialSheenTexture(): CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  const grad = ctx.createRadialGradient(64, 64, 4, 64, 64, 64);
  grad.addColorStop(0, "rgba(255,255,255,1)");
  grad.addColorStop(0.55, "rgba(255,255,255,0.45)");
  grad.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

/** Soft feathered floor sheen confined strictly inside the 3.2×3.2 room floor. */
export function FakeReflection({ color, opacity = 0.14 }: { color: string; opacity?: number }) {
  const map = useMemo(() => createRadialSheenTexture(), []);
  useEffect(() => () => map?.dispose(), [map]);
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.012, 0.05]}>
      <planeGeometry args={[2.2, 2.2]} />
      <meshBasicMaterial color={color} map={map} transparent opacity={opacity} depthWrite={false} />
    </mesh>
  );
}

function createBeamGradientTexture(): CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = 16;
  canvas.height = 128;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  const grad = ctx.createLinearGradient(0, 0, 0, 128);
  grad.addColorStop(0, "rgba(255,255,255,0)");
  grad.addColorStop(0.18, "rgba(255,255,255,0.75)");
  grad.addColorStop(0.65, "rgba(255,255,255,0.38)");
  grad.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 16, 128);
  const tex = new CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

export function GlowBeam({
  color,
  position,
  rotation,
  opacity = 0.18,
}: {
  color: string;
  position: Vec3;
  rotation?: Vec3;
  opacity?: number;
}) {
  const map = useMemo(() => createBeamGradientTexture(), []);
  useEffect(() => () => map?.dispose(), [map]);
  return (
    <mesh position={position} rotation={rotation}>
      <coneGeometry args={[0.28, 1.05, 28, 1, true]} />
      <meshBasicMaterial
        color={color}
        map={map}
        transparent
        opacity={opacity}
        depthWrite={false}
        side={DoubleSide}
      />
    </mesh>
  );
}
