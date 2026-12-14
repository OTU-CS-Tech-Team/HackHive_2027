"use client";

import { useEffect, useMemo } from "react";
import { CanvasTexture, RepeatWrapping, SRGBColorSpace, type Texture } from "three";
import { ROOM_SIZE, WALL_HEIGHT, type YearTheme } from "./themes";

function marbleTexture(vein: string, withRing: boolean) {
  const size = 768;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  // Dark marble field with cool charcoal base so gold veins read clearly.
  const field = ctx.createRadialGradient(size / 2, size / 2, size * 0.05, size / 2, size / 2, size * 0.78);
  field.addColorStop(0, "#3a3430");
  field.addColorStop(0.35, "#24201c");
  field.addColorStop(0.7, "#181410");
  field.addColorStop(1, "#0c0a08");
  ctx.fillStyle = field;
  ctx.fillRect(0, 0, size, size);

  ctx.globalAlpha = 0.14;
  for (let i = 0; i < 32; i += 1) {
    ctx.fillStyle = i % 2 === 0 ? "#3a322c" : "#0e0c0a";
    ctx.beginPath();
    ctx.ellipse((i * 97) % size, (i * 61) % size, 70 + (i % 5) * 16, 36 + (i % 4) * 10, (i % 7) * 0.4, 0, Math.PI * 2);
    ctx.fill();
  }

  const veins = [
    [60, 40, 180, 110, 320, 60, 480, 130],
    [30, 280, 200, 250, 380, 340, 600, 300],
    [120, 560, 260, 500, 420, 600, 700, 540],
    [520, 30, 580, 160, 650, 280, 730, 460],
    [150, 150, 260, 230, 210, 380, 320, 500],
    [360, 90, 430, 200, 500, 320, 580, 440],
    [80, 420, 180, 460, 280, 400, 400, 480],
  ];
  ctx.lineCap = "round";
  for (const [x0, y0, x1, y1, x2, y2, x3, y3] of veins) {
    ctx.globalAlpha = 0.7;
    ctx.strokeStyle = vein;
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.bezierCurveTo(x1, y1, x2, y2, x3, y3);
    ctx.stroke();
    ctx.globalAlpha = 0.3;
    ctx.strokeStyle = "#fff1c2";
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }

  if (withRing) {
    const cx = size / 2;
    const cy = size / 2;
    ctx.globalAlpha = 0.92;
    ctx.strokeStyle = vein;
    for (const [radius, width] of [
      [110, 2.5],
      [148, 6],
      [186, 2.5],
    ] as const) {
      ctx.lineWidth = width;
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.globalAlpha = 0.32;
    ctx.beginPath();
    for (let i = 0; i < 18; i += 1) {
      const a = (i / 18) * Math.PI * 2;
      ctx.moveTo(cx + Math.cos(a) * 110, cy + Math.sin(a) * 110);
      ctx.lineTo(cx + Math.cos(a) * 186, cy + Math.sin(a) * 186);
    }
    ctx.stroke();
  }

  ctx.globalAlpha = 1;
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.wrapS = texture.wrapT = RepeatWrapping;
  return texture;
}

function tileTexture(base: string, line: string) {
  const size = 128;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  const gloss = ctx.createLinearGradient(0, 0, size, size);
  gloss.addColorStop(0, "#6e6e6e");
  gloss.addColorStop(0.45, base);
  gloss.addColorStop(1, "#404040");
  ctx.fillStyle = gloss;
  ctx.fillRect(0, 0, size, size);
  ctx.fillStyle = "rgba(255,255,255,0.14)";
  ctx.fillRect(10, 8, 46, 20);
  ctx.strokeStyle = line;
  ctx.lineWidth = 5;
  ctx.strokeRect(1, 1, size - 2, size - 2);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.repeat.set(7, 7);
  return texture;
}

function creamTexture(base: string) {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, size, size);
  ctx.strokeStyle = "rgba(120,100,70,0.18)";
  ctx.lineWidth = 2;
  for (let i = 0; i <= 8; i += 1) {
    ctx.beginPath();
    ctx.moveTo((i / 8) * size, 0);
    ctx.lineTo((i / 8) * size, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, (i / 8) * size);
    ctx.lineTo(size, (i / 8) * size);
    ctx.stroke();
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.repeat.set(4, 4);
  return texture;
}

function WallPanel({
  theme,
  wall,
}: {
  theme: YearTheme;
  wall: "left" | "right";
}) {
  const isLeft = wall === "left";
  const midY = WALL_HEIGHT * 0.28;

  if (theme.year === 2024) {
    return (
      <group>
        {/* Wainscot */}
        <mesh position={isLeft ? [0.08, midY / 2, ROOM_SIZE / 2] : [ROOM_SIZE / 2, midY / 2, 0.08]}>
          <boxGeometry args={isLeft ? [0.05, midY, ROOM_SIZE * 0.96] : [ROOM_SIZE * 0.96, midY, 0.05]} />
          <meshStandardMaterial color={theme.wallAccent} roughness={0.75} />
        </mesh>
        <mesh position={isLeft ? [0.09, midY, ROOM_SIZE / 2] : [ROOM_SIZE / 2, midY, 0.09]}>
          <boxGeometry args={isLeft ? [0.06, 0.06, ROOM_SIZE * 0.96] : [ROOM_SIZE * 0.96, 0.06, 0.06]} />
          <meshStandardMaterial color={theme.trim} metalness={0.7} roughness={0.35} />
        </mesh>
      </group>
    );
  }

  if (theme.year === 2025) {
    return (
      <group>
        <mesh position={isLeft ? [0.08, 0.08, ROOM_SIZE / 2] : [ROOM_SIZE / 2, 0.08, 0.08]}>
          <boxGeometry args={isLeft ? [0.05, 0.16, ROOM_SIZE * 0.96] : [ROOM_SIZE * 0.96, 0.16, 0.05]} />
          <meshStandardMaterial color={theme.trim} metalness={0.65} roughness={0.35} />
        </mesh>
        <mesh position={isLeft ? [0.08, WALL_HEIGHT * 0.42, ROOM_SIZE / 2] : [ROOM_SIZE / 2, WALL_HEIGHT * 0.42, 0.08]}>
          <boxGeometry args={isLeft ? [0.04, 0.05, ROOM_SIZE * 0.9] : [ROOM_SIZE * 0.9, 0.05, 0.04]} />
          <meshStandardMaterial color={theme.trim} metalness={0.7} roughness={0.32} />
        </mesh>
      </group>
    );
  }

  // 2026 — low wainscot + thin chair-rail only (no tall panels; those read as ghosts).
  return (
    <group>
      <mesh position={isLeft ? [0.08, 0.1, ROOM_SIZE / 2] : [ROOM_SIZE / 2, 0.1, 0.08]}>
        <boxGeometry args={isLeft ? [0.05, 0.2, ROOM_SIZE * 0.96] : [ROOM_SIZE * 0.96, 0.2, 0.05]} />
        <meshStandardMaterial color={theme.wallAccent} roughness={0.72} />
      </mesh>
      <mesh position={isLeft ? [0.09, 0.22, ROOM_SIZE / 2] : [ROOM_SIZE / 2, 0.22, 0.09]}>
        <boxGeometry args={isLeft ? [0.04, 0.045, ROOM_SIZE * 0.96] : [ROOM_SIZE * 0.96, 0.045, 0.04]} />
        <meshStandardMaterial color={theme.trim} metalness={0.5} roughness={0.38} />
      </mesh>
      <mesh position={isLeft ? [0.085, WALL_HEIGHT * 0.72, ROOM_SIZE / 2] : [ROOM_SIZE / 2, WALL_HEIGHT * 0.72, 0.085]}>
        <boxGeometry args={isLeft ? [0.03, 0.035, ROOM_SIZE * 0.9] : [ROOM_SIZE * 0.9, 0.035, 0.03]} />
        <meshStandardMaterial color={theme.trim} metalness={0.55} roughness={0.36} />
      </mesh>
    </group>
  );
}

export default function RoomShell({ theme }: { theme: YearTheme; lite: boolean }) {
  const floorMap = useMemo(() => {
    if (typeof document === "undefined") return null;
    if (theme.year === 2026) return tileTexture(theme.floor, theme.floorVein);
    if (theme.year === 2025) return creamTexture(theme.floor);
    return marbleTexture(theme.floorVein, true);
  }, [theme]);

  useEffect(() => {
    return () => {
      (floorMap as Texture | null)?.dispose();
    };
  }, [floorMap]);

  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[ROOM_SIZE / 2, 0, ROOM_SIZE / 2]}>
        <planeGeometry args={[ROOM_SIZE, ROOM_SIZE]} />
        <meshStandardMaterial
          color="#ffffff"
          map={floorMap ?? undefined}
          roughness={theme.year === 2025 ? 0.2 : theme.year === 2026 ? 0.12 : 0.35}
          metalness={theme.year === 2026 ? 0.5 : theme.year === 2024 ? 0.22 : 0.1}
          emissive={theme.year === 2024 ? "#2a1c0c" : "#000000"}
          emissiveIntensity={theme.year === 2024 ? 0.38 : 0}
        />
      </mesh>

      <mesh position={[0, WALL_HEIGHT / 2, ROOM_SIZE / 2]}>
        <boxGeometry args={[0.14, WALL_HEIGHT, ROOM_SIZE]} />
        <meshStandardMaterial color={theme.wall} roughness={0.82} metalness={0.04} />
      </mesh>
      <mesh position={[ROOM_SIZE / 2, WALL_HEIGHT / 2, 0]}>
        <boxGeometry args={[ROOM_SIZE, WALL_HEIGHT, 0.14]} />
        <meshStandardMaterial color={theme.wall} roughness={0.82} metalness={0.04} />
      </mesh>

      <WallPanel theme={theme} wall="left" />
      <WallPanel theme={theme} wall="right" />

      {/* Crown / base trim */}
      <mesh position={[0.1, WALL_HEIGHT - 0.07, ROOM_SIZE / 2]}>
        <boxGeometry args={[0.1, 0.14, ROOM_SIZE]} />
        <meshStandardMaterial color={theme.trim} metalness={0.75} roughness={0.32} />
      </mesh>
      <mesh position={[ROOM_SIZE / 2, WALL_HEIGHT - 0.07, 0.1]}>
        <boxGeometry args={[ROOM_SIZE, 0.14, 0.1]} />
        <meshStandardMaterial color={theme.trim} metalness={0.75} roughness={0.32} />
      </mesh>
      <mesh position={[0.1, 0.05, ROOM_SIZE / 2]}>
        <boxGeometry args={[0.1, 0.1, ROOM_SIZE]} />
        <meshStandardMaterial color={theme.trim} metalness={0.6} roughness={0.38} />
      </mesh>
      <mesh position={[ROOM_SIZE / 2, 0.05, 0.1]}>
        <boxGeometry args={[ROOM_SIZE, 0.1, 0.1]} />
        <meshStandardMaterial color={theme.trim} metalness={0.6} roughness={0.38} />
      </mesh>

      {theme.lightStyle === "glow-strips" && (
        <>
          <mesh position={[0.08, WALL_HEIGHT - 0.02, ROOM_SIZE / 2]}>
            <boxGeometry args={[0.06, 0.06, ROOM_SIZE * 0.96]} />
            <meshStandardMaterial color={theme.emissive} emissive={theme.emissive} emissiveIntensity={3.6} toneMapped={false} />
          </mesh>
          <mesh position={[ROOM_SIZE / 2, WALL_HEIGHT - 0.02, 0.08]}>
            <boxGeometry args={[ROOM_SIZE * 0.96, 0.06, 0.06]} />
            <meshStandardMaterial color={theme.emissive} emissive={theme.emissive} emissiveIntensity={3.6} toneMapped={false} />
          </mesh>
          <mesh position={[0.08, 0.05, ROOM_SIZE / 2]}>
            <boxGeometry args={[0.06, 0.05, ROOM_SIZE * 0.96]} />
            <meshStandardMaterial color={theme.emissive} emissive={theme.emissive} emissiveIntensity={2.8} toneMapped={false} />
          </mesh>
          <mesh position={[ROOM_SIZE / 2, 0.05, 0.08]}>
            <boxGeometry args={[ROOM_SIZE * 0.96, 0.05, 0.06]} />
            <meshStandardMaterial color={theme.emissive} emissive={theme.emissive} emissiveIntensity={2.8} toneMapped={false} />
          </mesh>
          <mesh position={[0.08, WALL_HEIGHT / 2, 0.08]}>
            <boxGeometry args={[0.06, WALL_HEIGHT, 0.06]} />
            <meshStandardMaterial color={theme.emissive} emissive={theme.emissive} emissiveIntensity={3.2} toneMapped={false} />
          </mesh>
          {/* End-margin verticals only — mid-wall strips would collide with hero paintings. */}
          <mesh position={[0.09, WALL_HEIGHT * 0.5, ROOM_SIZE * 0.08]}>
            <boxGeometry args={[0.04, WALL_HEIGHT * 0.72, 0.04]} />
            <meshStandardMaterial color={theme.emissive} emissive={theme.emissive} emissiveIntensity={2.8} toneMapped={false} />
          </mesh>
          <mesh position={[ROOM_SIZE * 0.08, WALL_HEIGHT * 0.5, 0.09]}>
            <boxGeometry args={[0.04, WALL_HEIGHT * 0.72, 0.04]} />
            <meshStandardMaterial color={theme.emissive} emissive={theme.emissive} emissiveIntensity={2.8} toneMapped={false} />
          </mesh>
          <mesh position={[ROOM_SIZE * 0.92, WALL_HEIGHT * 0.5, 0.09]}>
            <boxGeometry args={[0.04, WALL_HEIGHT * 0.72, 0.04]} />
            <meshStandardMaterial color={theme.emissive} emissive={theme.emissive} emissiveIntensity={2.8} toneMapped={false} />
          </mesh>
        </>
      )}
    </group>
  );
}
