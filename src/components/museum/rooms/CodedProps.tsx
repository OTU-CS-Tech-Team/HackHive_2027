"use client";

import { useEffect, useRef, useState } from "react";
import { CanvasTexture, DoubleSide, SRGBColorSpace, TextureLoader, type Texture } from "three";
import { GlbProp, useGLTF } from "./gltf";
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
              <meshStandardMaterial {...mat(theme.accent, { emissive: theme.glow, emissiveIntensity: 0.7, roughness: 0.4 })} />
            </mesh>
            <pointLight color={theme.light} intensity={0.35} distance={3.5} decay={2} />
          </group>
        );
      })}
    </group>
  );
}

export function Arch({ theme, position, rotation }: { theme: RoomTheme; position: Vec3; rotation?: Vec3 }) {
  return (
    <group position={position} rotation={rotation}>
      <mesh position={[-0.55, 0.7, 0]}>
        <boxGeometry args={[0.18, 1.4, 0.12]} />
        <meshStandardMaterial {...mat(theme.trim, { metalness: 0.35, roughness: 0.4 })} />
      </mesh>
      <mesh position={[0.55, 0.7, 0]}>
        <boxGeometry args={[0.18, 1.4, 0.12]} />
        <meshStandardMaterial {...mat(theme.trim, { metalness: 0.35, roughness: 0.4 })} />
      </mesh>
      <mesh position={[0, 1.45, 0]}>
        <boxGeometry args={[1.28, 0.18, 0.14]} />
        <meshStandardMaterial {...mat(theme.trim, { metalness: 0.4, roughness: 0.35 })} />
      </mesh>
      <mesh position={[0, 1.05, 0]} rotation={[0, 0, Math.PI / 2]}>
        <torusGeometry args={[0.55, 0.09, 6, 12, Math.PI]} />
        <meshStandardMaterial {...mat(theme.trim, { metalness: 0.4, roughness: 0.35 })} />
      </mesh>
      <mesh position={[0, 0.85, -0.02]}>
        <planeGeometry args={[0.9, 1.5]} />
        <meshStandardMaterial color="#2a0c12" emissive={theme.glow} emissiveIntensity={0.15} side={DoubleSide} />
      </mesh>
    </group>
  );
}

export function Banner({ theme, position }: { theme: RoomTheme; position: Vec3 }) {
  return (
    <group position={position}>
      <mesh position={[0, 0.55, 0]}>
        <boxGeometry args={[0.55, 0.95, 0.04]} />
        <meshStandardMaterial {...mat(theme.walls === "#1a2a4a" ? "#152238" : theme.walls)} />
      </mesh>
      <mesh position={[0, 0.7, 0.025]}>
        <boxGeometry args={[0.18, 0.42, 0.02]} />
        <meshStandardMaterial {...mat("#f0ebe0")} />
      </mesh>
      <mesh position={[0, 1.05, 0]}>
        <boxGeometry args={[0.6, 0.06, 0.06]} />
        <meshStandardMaterial {...mat(theme.trim, { metalness: 0.5 })} />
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
        <meshStandardMaterial {...mat(theme.accent, { emissive: theme.light, emissiveIntensity: 0.9, roughness: 0.35 })} />
      </mesh>
      <pointLight color={theme.light} intensity={0.4} distance={2.8} decay={2} position={[0, -0.1, 0.15]} />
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

export function TrackLights({ theme, compact }: { theme: RoomTheme; compact?: boolean }) {
  const count = compact ? 2 : 3;
  return (
    <group position={[0.2, 1.95, 0.2]}>
      <mesh rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.02, 0.02, 2.2, 5]} />
        <meshStandardMaterial {...mat("#2a2a30", { metalness: 0.6 })} />
      </mesh>
      {Array.from({ length: count }, (_, i) => {
        const x = -0.7 + (i / Math.max(count - 1, 1)) * 1.4;
        return (
          <group key={i} position={[x, -0.08, 0]} rotation={[0.55, 0, 0]}>
            <mesh>
              <cylinderGeometry args={[0.05, 0.07, 0.14, 6]} />
              <meshStandardMaterial {...mat("#3a3a42", { metalness: 0.5 })} />
            </mesh>
            <mesh position={[0, -0.08, 0]}>
              <sphereGeometry args={[0.035, 5, 4]} />
              <meshStandardMaterial {...mat(theme.light, { emissive: theme.glow, emissiveIntensity: 1 })} />
            </mesh>
            <spotLight color={theme.light} intensity={1.1} distance={5} angle={0.45} penumbra={0.5} position={[0, -0.1, 0]} />
          </group>
        );
      })}
    </group>
  );
}

export function GlassCase({ theme, position }: { theme: RoomTheme; position: Vec3 }) {
  return (
    <group position={position}>
      <mesh position={[0, 0.05, 0]}>
        <boxGeometry args={[0.55, 0.1, 0.4]} />
        <meshStandardMaterial {...mat("#1a1a1e", { metalness: 0.4 })} />
      </mesh>
      <mesh position={[0, 0.45, 0]}>
        <boxGeometry args={[0.5, 0.7, 0.35]} />
        <meshStandardMaterial color="#c8d8e8" transparent opacity={0.18} roughness={0.1} metalness={0.1} flatShading />
      </mesh>
      <mesh position={[0, 0.82, 0]}>
        <boxGeometry args={[0.55, 0.05, 0.4]} />
        <meshStandardMaterial {...mat("#1a1a1e", { metalness: 0.45 })} />
      </mesh>
      <mesh position={[0, 0.35, 0]}>
        <boxGeometry args={[0.12, 0.12, 0.12]} />
        <meshStandardMaterial {...mat(theme.accent, { metalness: 0.7, emissive: theme.glow, emissiveIntensity: 0.2 })} />
      </mesh>
    </group>
  );
}

export function Column({ theme, position }: { theme: RoomTheme; position: Vec3 }) {
  return (
    <group position={position}>
      <mesh position={[0, 1, 0]}>
        <cylinderGeometry args={[0.12, 0.14, 2, 8]} />
        <meshStandardMaterial {...mat(theme.trim, { metalness: 0.25, roughness: 0.45 })} />
      </mesh>
      <mesh position={[0, 2.05, 0]}>
        <boxGeometry args={[0.34, 0.12, 0.34]} />
        <meshStandardMaterial {...mat(theme.trim, { metalness: 0.3 })} />
      </mesh>
      <mesh position={[0, 0.05, 0]}>
        <boxGeometry args={[0.32, 0.1, 0.32]} />
        <meshStandardMaterial {...mat(theme.trim, { metalness: 0.3 })} />
      </mesh>
    </group>
  );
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
    const fallback = () => {
      if (!cancelled) setTexture(paintingTexture(painting, theme));
    };
    if (!painting.thumbnail) {
      fallback();
      return;
    }
    const loader = new TextureLoader();
    loader.setCrossOrigin("anonymous");
    loader.load(
      painting.thumbnail,
      (map) => {
        if (cancelled) return;
        map.colorSpace = SRGBColorSpace;
        map.needsUpdate = true;
        setTexture(map);
      },
      undefined,
      () => fallback(),
    );
    return () => {
      cancelled = true;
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
  interactive = false,
  onSelect,
}: {
  theme: RoomTheme;
  painting: RoomPainting;
  position: Vec3;
  rotation?: Vec3;
  scale?: number;
  interactive?: boolean;
  onSelect?: (painting: RoomPainting) => void;
}) {
  const texture = usePaintingTexture(painting, theme);
  const pointer = useRef<{ x: number; y: number } | null>(null);
  const modern = theme.style === "modern";
  const frameUrl = modern ? "/museum/rooms/frame-2026.glb" : "/museum/rooms/frame-2024.glb";
  const frameReady = Boolean(useGLTF(frameUrl));
  const frameColor = modern ? theme.trim : theme.accent;
  const thickness = modern ? 0.03 : 0.07;
  const w = 0.55 * scale;
  const h = 0.7 * scale;
  const selectable = interactive && painting.kind === "project" && Boolean(onSelect);

  return (
    <group
      position={position}
      rotation={rotation}
      onPointerOver={selectable ? (event) => { event.stopPropagation(); document.body.style.cursor = "pointer"; } : undefined}
      onPointerOut={selectable ? () => { document.body.style.cursor = "auto"; } : undefined}
      onPointerDown={selectable ? (event) => {
        event.stopPropagation();
        pointer.current = { x: event.clientX, y: event.clientY };
      } : undefined}
      onPointerUp={selectable ? (event) => {
        event.stopPropagation();
        const start = pointer.current;
        pointer.current = null;
        if (!start) return;
        const dx = event.clientX - start.x;
        const dy = event.clientY - start.y;
        if (dx * dx + dy * dy < 36) onSelect?.(painting);
      } : undefined}
    >
      <mesh position={[0, 0, 0.002]}>
        <planeGeometry args={[w * (frameReady ? 0.82 : 0.92), h * (frameReady ? 0.82 : 0.92)]} />
        {texture ? <meshBasicMaterial map={texture} /> : <meshStandardMaterial {...mat(theme.walls)} />}
      </mesh>
      {frameReady ? (
        modern ? (
          <GlbProp url={frameUrl} targetHeight={h * 1.12} sitOnFloor={false} recolor={{ kind: "bronze" }} />
        ) : (
          <GlbProp
            url={frameUrl}
            targetHeight={h * 1.12}
            sitOnFloor={false}
            localRotation={[Math.PI / 2, 0, 0]}
            recolor={{ kind: "gold" }}
          />
        )
      ) : (
        <>
          <mesh position={[0, h / 2 + thickness / 2, 0]}>
            <boxGeometry args={[w + thickness * 2, thickness, 0.04]} />
            <meshStandardMaterial {...mat(frameColor, { metalness: 0.55, roughness: 0.35 })} />
          </mesh>
          <mesh position={[0, -h / 2 - thickness / 2, 0]}>
            <boxGeometry args={[w + thickness * 2, thickness, 0.04]} />
            <meshStandardMaterial {...mat(frameColor, { metalness: 0.55, roughness: 0.35 })} />
          </mesh>
          <mesh position={[-w / 2 - thickness / 2, 0, 0]}>
            <boxGeometry args={[thickness, h, 0.04]} />
            <meshStandardMaterial {...mat(frameColor, { metalness: 0.55, roughness: 0.35 })} />
          </mesh>
          <mesh position={[w / 2 + thickness / 2, 0, 0]}>
            <boxGeometry args={[thickness, h, 0.04]} />
            <meshStandardMaterial {...mat(frameColor, { metalness: 0.55, roughness: 0.35 })} />
          </mesh>
        </>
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
      <coneGeometry args={[0.35, 1.2, 6, 1, true]} />
      <meshBasicMaterial color={color} transparent opacity={0.12} depthWrite={false} side={DoubleSide} />
    </mesh>
  );
}
