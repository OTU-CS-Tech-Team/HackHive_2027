"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  BoxGeometry,
  CanvasTexture,
  CylinderGeometry,
  DoubleSide,
  SRGBColorSpace,
  TextureLoader,
  TorusGeometry,
  type InstancedMesh,
  type Texture,
} from "three";
import { composeMatrix, mergeStaticGeometries } from "./geometryUtils";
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

export function Bench({ theme, position = [0, 0, 1.15] as Vec3, compact }: { theme: RoomTheme; position?: Vec3; compact?: boolean }) {
  const w = compact ? 1.1 : 1.55;
  return (
    <group position={position}>
      <mesh position={[0, 0.22, 0]} castShadow={false}>
        <boxGeometry args={[w, 0.12, 0.42]} />
        <meshStandardMaterial {...mat(theme.bench, { roughness: 0.85 })} />
      </mesh>
      <mesh position={[0, 0.1, 0]}>
        <boxGeometry args={[w * 0.92, 0.08, 0.08]} />
        <meshStandardMaterial {...mat(theme.trim, { metalness: 0.45, roughness: 0.35 })} />
      </mesh>
      {([-0.62, 0.62] as const).map((x) => (
        <mesh key={x} position={[x * (w / 1.55), 0.08, 0]}>
          <boxGeometry args={[0.08, 0.16, 0.36]} />
          <meshStandardMaterial {...mat(theme.trim, { metalness: 0.4, roughness: 0.4 })} />
        </mesh>
      ))}
    </group>
  );
}

export function Plant({ theme, position }: { theme: RoomTheme; position: Vec3 }) {
  return (
    <group position={position}>
      <mesh position={[0, 0.12, 0]}>
        <cylinderGeometry args={[0.14, 0.11, 0.24, 6]} />
        <meshStandardMaterial {...mat(theme.plantPot)} />
      </mesh>
      <mesh position={[0, 0.38, 0]}>
        <sphereGeometry args={[0.22, 7, 6]} />
        <meshStandardMaterial {...mat(theme.plantFoliage)} />
      </mesh>
      <mesh position={[0.12, 0.48, 0.05]}>
        <sphereGeometry args={[0.12, 6, 5]} />
        <meshStandardMaterial {...mat(theme.plantFoliage)} />
      </mesh>
    </group>
  );
}

export function Pedestal({ color = "#1a1a1e", height = 0.7, radius = 0.28, position = [0, 0, 0] as Vec3 }: { color?: string; height?: number; radius?: number; position?: Vec3 }) {
  const geometry = useMemo(() => {
    const base = new CylinderGeometry(radius * 1.15, radius * 1.2, 0.1, 8);
    const shaft = new CylinderGeometry(radius * 0.72, radius * 0.85, height, 8);
    const cap = new CylinderGeometry(radius, radius * 0.95, 0.08, 8);
    const merged = mergeStaticGeometries([
      { geometry: base, matrix: composeMatrix([0, 0.05, 0]) },
      { geometry: shaft, matrix: composeMatrix([0, height / 2, 0]) },
      { geometry: cap, matrix: composeMatrix([0, height, 0]) },
    ]);
    base.dispose();
    shaft.dispose();
    cap.dispose();
    return merged;
  }, [height, radius]);
  useEffect(() => () => geometry.dispose(), [geometry]);

  return (
    <mesh position={position} geometry={geometry}>
      <meshStandardMaterial {...mat(color, { roughness: 0.42, metalness: 0.15 })} />
    </mesh>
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

/** Symmetric round arch: two columns + semicircular crown (merged into 1 trim draw call + 1 back plane). */
export function Arch({ theme, position, rotation }: { theme: RoomTheme; position: Vec3; rotation?: Vec3 }) {
  const radius = 0.52;
  const tube = 0.078;
  const columnH = 1.12;
  const trim = mat(theme.trim, { metalness: 0.55, roughness: 0.28 });

  const archGeometry = useMemo(() => {
    const baseGeo = new CylinderGeometry(tube * 1.45, tube * 1.45, 0.09, 12);
    const colGeo = new CylinderGeometry(tube, tube, columnH, 14);
    const crownGeo = new TorusGeometry(radius, tube, 14, 36, Math.PI);
    const merged = mergeStaticGeometries([
      { geometry: baseGeo, matrix: composeMatrix([-radius, 0.045, 0.02]) },
      { geometry: baseGeo, matrix: composeMatrix([radius, 0.045, 0.02]) },
      { geometry: colGeo, matrix: composeMatrix([-radius, columnH / 2, 0.02]) },
      { geometry: colGeo, matrix: composeMatrix([radius, columnH / 2, 0.02]) },
      { geometry: crownGeo, matrix: composeMatrix([0, columnH, 0.02]) },
    ]);
    baseGeo.dispose();
    colGeo.dispose();
    crownGeo.dispose();
    return merged;
  }, []);
  useEffect(() => () => archGeometry.dispose(), [archGeometry]);

  return (
    <group position={position} rotation={rotation}>
      <mesh geometry={archGeometry}>
        <meshStandardMaterial {...trim} />
      </mesh>
      <mesh position={[0, columnH * 0.5, -0.02]}>
        <planeGeometry args={[radius * 1.5, columnH * 0.9]} />
        <meshStandardMaterial color="#12060a" emissive={theme.glow} emissiveIntensity={0.05} side={DoubleSide} />
      </mesh>
    </group>
  );
}

/** Instanced banners: 2 draw calls total (cloth + trim) regardless of banner count. */
export function BannerGroup({ positions }: { positions: Vec3[] }) {
  const clothRef = useRef<InstancedMesh>(null);
  const trimRef = useRef<InstancedMesh>(null);
  const cloth = "#1b2a4a";
  const trimColor = "#e8e0d0";

  const { clothGeo, trimGeo } = useMemo(() => {
    const main = new BoxGeometry(0.72, 1.4, 0.05);
    const tip = new BoxGeometry(0.32, 0.32, 0.04);
    const cGeo = mergeStaticGeometries([
      { geometry: main, matrix: composeMatrix([0, 0.72, 0.04]) },
      { geometry: tip, matrix: composeMatrix([0, 0.05, 0.04], [0, 0, Math.PI / 4]) },
    ]);
    main.dispose();
    tip.dispose();

    const emblem = new BoxGeometry(0.26, 0.55, 0.02);
    const bar = new BoxGeometry(0.78, 0.09, 0.09);
    const rail = new BoxGeometry(0.04, 1.4, 0.04);
    const tGeo = mergeStaticGeometries([
      { geometry: emblem, matrix: composeMatrix([0, 0.9, 0.07]) },
      { geometry: bar, matrix: composeMatrix([0, 1.42, 0.02]) },
      { geometry: rail, matrix: composeMatrix([-0.34, 0.72, 0.05]) },
      { geometry: rail, matrix: composeMatrix([0.34, 0.72, 0.05]) },
    ]);
    emblem.dispose();
    bar.dispose();
    rail.dispose();
    return { clothGeo: cGeo, trimGeo: tGeo };
  }, []);

  useEffect(
    () => () => {
      clothGeo.dispose();
      trimGeo.dispose();
    },
    [clothGeo, trimGeo],
  );

  useLayoutEffect(() => {
    for (let i = 0; i < positions.length; i += 1) {
      const m = composeMatrix(positions[i]);
      clothRef.current?.setMatrixAt(i, m);
      trimRef.current?.setMatrixAt(i, m);
    }
    if (clothRef.current) clothRef.current.instanceMatrix.needsUpdate = true;
    if (trimRef.current) trimRef.current.instanceMatrix.needsUpdate = true;
  }, [positions]);

  if (positions.length === 0) return null;

  return (
    <group>
      <instancedMesh ref={clothRef} args={[clothGeo, undefined, positions.length]}>
        <meshStandardMaterial
          color={cloth}
          emissive={cloth}
          emissiveIntensity={0.12}
          roughness={0.72}
          metalness={0.04}
          flatShading
        />
      </instancedMesh>
      <instancedMesh ref={trimRef} args={[trimGeo, undefined, positions.length]}>
        <meshStandardMaterial {...mat(trimColor, { metalness: 0.25, roughness: 0.5 })} />
      </instancedMesh>
    </group>
  );
}

export function Banner({ position }: { theme: RoomTheme; position: Vec3 }) {
  const positions = useMemo<Vec3[]>(() => [position], [position]);
  return <BannerGroup positions={positions} />;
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

/** Merge multiple neon strips sharing one color into a single draw call. */
export function LightStripGroup({
  color,
  strips,
}: {
  color: string;
  strips: Array<{ position: Vec3; rotation?: Vec3; length?: number }>;
}) {
  const geometry = useMemo(() => {
    const parts = strips.map((s) => {
      const geo = new BoxGeometry(0.04, s.length ?? 1.6, 0.04);
      return { geometry: geo, matrix: composeMatrix(s.position, s.rotation) };
    });
    const merged = mergeStaticGeometries(parts);
    for (const p of parts) p.geometry.dispose();
    return merged;
  }, [strips]);
  useEffect(() => () => geometry.dispose(), [geometry]);

  return (
    <mesh geometry={geometry}>
      <meshStandardMaterial color={color} emissive={color} emissiveIntensity={1.2} roughness={0.3} flatShading />
    </mesh>
  );
}

/** Instanced glass display cases: 5 draw calls total across all cases in a room. */
export function GlassCaseGroup({ theme, positions }: { theme: RoomTheme; positions: Vec3[] }) {
  const frameRef = useRef<InstancedMesh>(null);
  const glassRef = useRef<InstancedMesh>(null);
  const postsRef = useRef<InstancedMesh>(null);
  const rimRef = useRef<InstancedMesh>(null);
  const itemRef = useRef<InstancedMesh>(null);

  const geos = useMemo(() => {
    const base = new BoxGeometry(0.48, 0.1, 0.36);
    const lid = new BoxGeometry(0.48, 0.05, 0.36);
    const frameGeo = mergeStaticGeometries([
      { geometry: base, matrix: composeMatrix([0, 0.05, 0]) },
      { geometry: lid, matrix: composeMatrix([0, 0.88, 0]) },
    ]);
    base.dispose();
    lid.dispose();

    const glassGeo = new BoxGeometry(0.44, 0.76, 0.32);
    glassGeo.translate(0, 0.48, 0);

    const post = new BoxGeometry(0.025, 0.76, 0.025);
    const postsGeo = mergeStaticGeometries([
      { geometry: post, matrix: composeMatrix([-0.22, 0.48, 0]) },
      { geometry: post, matrix: composeMatrix([0.22, 0.48, 0]) },
    ]);
    post.dispose();

    const rimGeo = new BoxGeometry(0.5, 0.02, 0.38);
    rimGeo.translate(0, 0.92, 0);

    const itemGeo = new BoxGeometry(0.12, 0.12, 0.12);
    itemGeo.translate(0, 0.32, 0);

    return { frameGeo, glassGeo, postsGeo, rimGeo, itemGeo };
  }, []);

  useEffect(
    () => () => {
      geos.frameGeo.dispose();
      geos.glassGeo.dispose();
      geos.postsGeo.dispose();
      geos.rimGeo.dispose();
      geos.itemGeo.dispose();
    },
    [geos],
  );

  useLayoutEffect(() => {
    for (let i = 0; i < positions.length; i += 1) {
      const m = composeMatrix(positions[i]);
      frameRef.current?.setMatrixAt(i, m);
      glassRef.current?.setMatrixAt(i, m);
      postsRef.current?.setMatrixAt(i, m);
      rimRef.current?.setMatrixAt(i, m);
      itemRef.current?.setMatrixAt(i, m);
    }
    for (const ref of [frameRef, glassRef, postsRef, rimRef, itemRef]) {
      if (ref.current) ref.current.instanceMatrix.needsUpdate = true;
    }
  }, [positions]);

  if (positions.length === 0) return null;

  return (
    <group>
      <instancedMesh ref={frameRef} args={[geos.frameGeo, undefined, positions.length]}>
        <meshStandardMaterial {...mat("#3a3a44", { metalness: 0.55, roughness: 0.35 })} />
      </instancedMesh>
      <instancedMesh ref={glassRef} args={[geos.glassGeo, undefined, positions.length]}>
        <meshStandardMaterial
          color="#f0f7fc"
          transparent
          opacity={0.48}
          roughness={0.06}
          metalness={0.06}
          emissive={theme.glow}
          emissiveIntensity={0.45}
          flatShading
        />
      </instancedMesh>
      <instancedMesh ref={postsRef} args={[geos.postsGeo, undefined, positions.length]}>
        <meshStandardMaterial {...mat("#d0d8e0", { metalness: 0.5, roughness: 0.3, emissive: theme.glow, emissiveIntensity: 0.35 })} />
      </instancedMesh>
      <instancedMesh ref={rimRef} args={[geos.rimGeo, undefined, positions.length]}>
        <meshStandardMaterial color={theme.glow} emissive={theme.glow} emissiveIntensity={1.4} flatShading />
      </instancedMesh>
      <instancedMesh ref={itemRef} args={[geos.itemGeo, undefined, positions.length]}>
        <meshStandardMaterial {...mat(theme.accent, { metalness: 0.7, emissive: theme.glow, emissiveIntensity: 0.7 })} />
      </instancedMesh>
    </group>
  );
}

export function GlassCase({ theme, position }: { theme: RoomTheme; position: Vec3 }) {
  const positions = useMemo<Vec3[]>(() => [position], [position]);
  return <GlassCaseGroup theme={theme} positions={positions} />;
}

function paintingTexture(painting: RoomPainting, theme: RoomTheme) {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 320;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  const bg = painting.kind === "banner" ? theme.walls : "#2a2430";
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  if (painting.kind === "banner") {
    ctx.fillStyle = theme.accent;
    ctx.fillRect(24, 40, canvas.width - 48, 8);
    ctx.fillStyle = "#fff6e0";
    ctx.font = "bold 42px Georgia, serif";
    ctx.textAlign = "center";
    ctx.fillText(String(theme.year), canvas.width / 2, 150);
    ctx.font = "22px Georgia, serif";
    ctx.fillStyle = theme.accent;
    ctx.fillText("HackHive", canvas.width / 2, 190);
  } else {
    ctx.fillStyle = theme.glow;
    ctx.globalAlpha = 0.25;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.globalAlpha = 1;
    ctx.fillStyle = "#fff6e0";
    ctx.font = "bold 22px Georgia, serif";
    ctx.textAlign = "center";
    wrapText(ctx, painting.title, canvas.width / 2, 140, canvas.width - 40, 28);
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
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
  const frameColor = modern ? theme.trim : theme.accent;
  const thickness = modern ? 0.05 : 0.1;
  const depth = modern ? 0.055 : 0.09;
  const w = 0.78 * scale;
  const h = 0.98 * scale;

  return (
    <group position={position} rotation={rotation}>
      {/* Mat board + artwork */}
      <mesh position={[0, 0, 0.012]}>
        <planeGeometry args={[w * 0.92, h * 0.92]} />
        <meshStandardMaterial color={modern ? "#1c1c20" : "#f4efe4"} roughness={0.9} flatShading />
      </mesh>
      <mesh position={[0, 0, 0.02]}>
        <planeGeometry args={[w * 0.82, h * 0.82]} />
        {texture ? <meshBasicMaterial map={texture} /> : <meshStandardMaterial {...mat(theme.walls)} />}
      </mesh>
      {/* Gold (2024/2025) or thin bronze (2026) frame rails */}
      <mesh position={[0, h / 2 + thickness / 2, 0.01]}>
        <boxGeometry args={[w + thickness * 2, thickness, depth]} />
        <meshStandardMaterial {...mat(frameColor, { metalness: 0.7, roughness: 0.28 })} />
      </mesh>
      <mesh position={[0, -h / 2 - thickness / 2, 0.01]}>
        <boxGeometry args={[w + thickness * 2, thickness, depth]} />
        <meshStandardMaterial {...mat(frameColor, { metalness: 0.7, roughness: 0.28 })} />
      </mesh>
      <mesh position={[-w / 2 - thickness / 2, 0, 0.01]}>
        <boxGeometry args={[thickness, h, depth]} />
        <meshStandardMaterial {...mat(frameColor, { metalness: 0.7, roughness: 0.28 })} />
      </mesh>
      <mesh position={[w / 2 + thickness / 2, 0, 0.01]}>
        <boxGeometry args={[thickness, h, depth]} />
        <meshStandardMaterial {...mat(frameColor, { metalness: 0.7, roughness: 0.28 })} />
      </mesh>
      {modern ? (
        <GlbProp url="/museum/rooms/frame-2026.glb" targetHeight={h * 1.1} sitOnFloor={false} recolor={{ kind: "bronze" }} />
      ) : (
        <GlbProp
          url="/museum/rooms/frame-2024.glb"
          targetHeight={h * 1.1}
          sitOnFloor={false}
          localRotation={[Math.PI / 2, 0, 0]}
          recolor={{ kind: "gold" }}
        />
      )}
    </group>
  );
}

/** Soft fake floor sheen — a translucent plane, not a real reflection. */
export function FakeReflection({ color, opacity = 0.08 }: { color: string; opacity?: number }) {
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.015, 0.35]}>
      <circleGeometry args={[1.55, 24]} />
      <meshBasicMaterial color={color} transparent opacity={opacity} depthWrite={false} />
    </mesh>
  );
}

export function GlowBeam({ color, position, rotation }: { color: string; position: Vec3; rotation?: Vec3 }) {
  return (
    <mesh position={position} rotation={rotation}>
      <coneGeometry args={[0.32, 1.1, 8, 1, true]} />
      <meshBasicMaterial color={color} transparent opacity={0.14} depthWrite={false} side={DoubleSide} />
    </mesh>
  );
}
