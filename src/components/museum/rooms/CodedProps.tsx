"use client";

import { useEffect, useMemo, useState } from "react";
import {
  CanvasTexture,
  DoubleSide,
  LinearFilter,
  LinearMipmapLinearFilter,
  SRGBColorSpace,
  TextureLoader,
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
  const radius = 0.38;
  const tube = 0.064;
  const columnH = 0.98;
  const trim = mat(theme.trim, { metalness: 0.55, roughness: 0.28 });
  return (
    <group position={position} rotation={rotation}>
      <mesh position={[-radius, 0.045, 0.02]}>
        <cylinderGeometry args={[tube * 1.4, tube * 1.45, 0.09, 14]} />
        <meshStandardMaterial {...trim} />
      </mesh>
      <mesh position={[radius, 0.045, 0.02]}>
        <cylinderGeometry args={[tube * 1.4, tube * 1.45, 0.09, 14]} />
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
        <meshStandardMaterial color="#18080e" emissive={theme.glow} emissiveIntensity={0.08} side={DoubleSide} />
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
  const cloth = "#122140";
  const trim = "#e8dfc8";
  const gold = theme.accent;
  return (
    <group position={position} rotation={rotation}>
      {/* Main banner fabric mounted cleanly against the wall */}
      <mesh position={[0, 0.62, 0.03]}>
        <boxGeometry args={[0.48, 1.18, 0.035]} />
        <meshStandardMaterial
          color={cloth}
          emissive={cloth}
          emissiveIntensity={0.18}
          roughness={0.72}
          metalness={0.04}
          flatShading
        />
      </mesh>
      {/* Gold & cream top dowel bar */}
      <mesh position={[0, 1.24, 0.035]}>
        <boxGeometry args={[0.58, 0.08, 0.07]} />
        <meshStandardMaterial {...mat(gold, { metalness: 0.5, roughness: 0.35 })} />
      </mesh>
      {/* Crisp vertical cream side borders */}
      <mesh position={[-0.22, 0.62, 0.045]}>
        <boxGeometry args={[0.035, 1.18, 0.025]} />
        <meshStandardMaterial {...mat(trim, { metalness: 0.2, roughness: 0.5 })} />
      </mesh>
      <mesh position={[0.22, 0.62, 0.045]}>
        <boxGeometry args={[0.035, 1.18, 0.025]} />
        <meshStandardMaterial {...mat(trim, { metalness: 0.2, roughness: 0.5 })} />
      </mesh>
      {/* Bold high-contrast crest emblem + gold accent rules (readable at 360px) */}
      <mesh position={[0, 0.98, 0.055]}>
        <boxGeometry args={[0.32, 0.055, 0.015]} />
        <meshStandardMaterial {...mat(gold, { metalness: 0.45, roughness: 0.35 })} />
      </mesh>
      <mesh position={[0, 0.66, 0.055]} rotation={[0, 0, Math.PI / 4]}>
        <boxGeometry args={[0.22, 0.22, 0.018]} />
        <meshStandardMaterial {...mat(trim, { emissive: trim, emissiveIntensity: 0.2 })} />
      </mesh>
      <mesh position={[0, 0.66, 0.065]} rotation={[0, 0, Math.PI / 4]}>
        <boxGeometry args={[0.11, 0.11, 0.015]} />
        <meshStandardMaterial {...mat(gold, { metalness: 0.55, roughness: 0.3 })} />
      </mesh>
      <mesh position={[0, 0.32, 0.055]}>
        <boxGeometry args={[0.28, 0.045, 0.015]} />
        <meshStandardMaterial {...mat(gold, { metalness: 0.45, roughness: 0.35 })} />
      </mesh>
      {/* Pointed pennant tail */}
      <mesh position={[0, 0.04, 0.03]} rotation={[0, 0, Math.PI / 4]}>
        <boxGeometry args={[0.26, 0.26, 0.03]} />
        <meshStandardMaterial color={cloth} emissive={cloth} emissiveIntensity={0.14} roughness={0.72} flatShading />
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
    <group position={position}>
      <mesh position={[0, 0.05, 0]}>
        <boxGeometry args={[0.48, 0.1, 0.36]} />
        <meshStandardMaterial {...mat("#3a3a44", { metalness: 0.55, roughness: 0.35 })} />
      </mesh>
      {/* Frosted glass body — bright enough to read against black walls */}
      <mesh position={[0, 0.48, 0]}>
        <boxGeometry args={[0.44, 0.76, 0.32]} />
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
      </mesh>
      {([-0.22, 0.22] as const).map((x) => (
        <mesh key={`post-${x}`} position={[x, 0.48, 0]}>
          <boxGeometry args={[0.025, 0.76, 0.025]} />
          <meshStandardMaterial {...mat("#d0d8e0", { metalness: 0.5, roughness: 0.3, emissive: theme.glow, emissiveIntensity: 0.35 })} />
        </mesh>
      ))}
      <mesh position={[0, 0.88, 0]}>
        <boxGeometry args={[0.48, 0.05, 0.36]} />
        <meshStandardMaterial {...mat("#3a3a44", { metalness: 0.55 })} />
      </mesh>
      {/* Neon rim on the lid */}
      <mesh position={[0, 0.92, 0]}>
        <boxGeometry args={[0.5, 0.02, 0.38]} />
        <meshStandardMaterial color={theme.glow} emissive={theme.glow} emissiveIntensity={1.4} flatShading />
      </mesh>
      <mesh position={[0, 0.32, 0]}>
        <boxGeometry args={[0.12, 0.12, 0.12]} />
        <meshStandardMaterial {...mat(theme.accent, { metalness: 0.7, emissive: theme.glow, emissiveIntensity: 0.7 })} />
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
  const frameColor = modern ? theme.trim : theme.accent;
  const thickness = modern ? 0.048 : 0.082;
  const depth = modern ? 0.055 : 0.085;
  const w = 0.84 * scale;
  const h = 1.06 * scale;

  return (
    <group position={position} rotation={rotation}>
      {/* Mat board + artwork */}
      <mesh position={[0, 0, 0.012]}>
        <planeGeometry args={[w * 0.96, h * 0.96]} />
        <meshStandardMaterial color={modern ? "#1c1c20" : "#f6f0e4"} roughness={0.9} flatShading />
      </mesh>
      <mesh position={[0, 0, 0.022]}>
        <planeGeometry args={[w * 0.88, h * 0.88]} />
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
      <planeGeometry args={[2.5, 2.5]} />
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
      <coneGeometry args={[0.38, 1.35, 28, 1, true]} />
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
