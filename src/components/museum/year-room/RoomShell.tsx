"use client";

import { useMemo } from "react";
import { CanvasTexture, RepeatWrapping, SRGBColorSpace } from "three";
import { ROOM_SIZE, WALL_HEIGHT, type YearTheme } from "./themes";

function marbleTexture(base: string, vein: string, withRing: boolean) {
  const size = 768;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  // Warm marble field — light enough to read veins and the gold ring inlay.
  const field = ctx.createRadialGradient(size / 2, size / 2, size * 0.08, size / 2, size / 2, size * 0.75);
  field.addColorStop(0, "#7a6a58");
  field.addColorStop(0.4, "#5c4e42");
  field.addColorStop(0.75, base);
  field.addColorStop(1, "#3a3028");
  ctx.fillStyle = field;
  ctx.fillRect(0, 0, size, size);

  // Soft tonal variation
  ctx.globalAlpha = 0.12;
  for (let i = 0; i < 28; i += 1) {
    ctx.fillStyle = i % 2 === 0 ? "#8a7a68" : "#2a221c";
    ctx.beginPath();
    ctx.ellipse((i * 97) % size, (i * 61) % size, 80 + (i % 5) * 18, 40 + (i % 4) * 12, (i % 7) * 0.4, 0, Math.PI * 2);
    ctx.fill();
  }

  // Gold veins — readable, not scribble noise.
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
    ctx.globalAlpha = 0.55;
    ctx.strokeStyle = vein;
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.bezierCurveTo(x1, y1, x2, y2, x3, y3);
    ctx.stroke();
    ctx.globalAlpha = 0.28;
    ctx.strokeStyle = "#fff1c2";
    ctx.lineWidth = 1.8;
    ctx.stroke();
  }

  if (withRing) {
    const cx = size / 2;
    const cy = size / 2;
    ctx.globalAlpha = 0.9;
    ctx.strokeStyle = vein;
    for (const [radius, width] of [
      [110, 3],
      [148, 7],
      [186, 3],
    ] as const) {
      ctx.lineWidth = width;
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.globalAlpha = 0.35;
    ctx.beginPath();
    for (let i = 0; i < 18; i += 1) {
      const a = (i / 18) * Math.PI * 2;
      ctx.moveTo(cx + Math.cos(a) * 110, cy + Math.sin(a) * 110);
      ctx.lineTo(cx + Math.cos(a) * 186, cy + Math.sin(a) * 186);
    }
    ctx.stroke();
    ctx.globalAlpha = 0.18;
    ctx.fillStyle = vein;
    ctx.beginPath();
    ctx.arc(cx, cy, 148, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.globalAlpha = 0.1;
  ctx.fillStyle = "#ffffff";
  for (let i = 0; i < 50; i += 1) ctx.fillRect((i * 41) % size, (i * 59) % size, 2, 2);
  ctx.globalAlpha = 1;

  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.repeat.set(1, 1);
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

export default function RoomShell({ theme, lite }: { theme: YearTheme; lite: boolean }) {
  const floorMap = useMemo(() => {
    if (typeof document === "undefined") return null;
    if (theme.year === 2026) return tileTexture(theme.floor, theme.floorVein);
    if (theme.year === 2025) return creamTexture(theme.floor);
    return marbleTexture(theme.floor, theme.floorVein, true);
  }, [theme]);

  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[ROOM_SIZE / 2, 0, ROOM_SIZE / 2]} receiveShadow={!lite}>
        <planeGeometry args={[ROOM_SIZE, ROOM_SIZE]} />
        <meshStandardMaterial
          color="#ffffff"
          map={floorMap ?? undefined}
          roughness={theme.year === 2025 ? 0.18 : theme.year === 2026 ? 0.12 : 0.28}
          metalness={theme.year === 2026 ? 0.55 : theme.year === 2024 ? 0.18 : 0.12}
          emissive={theme.year === 2024 ? "#3a2e18" : theme.year === 2026 ? "#2a2a2a" : "#000000"}
          emissiveIntensity={theme.year === 2024 ? 0.35 : theme.year === 2026 ? 0.25 : 0}
        />
      </mesh>

      {/* Left wall */}
      <mesh position={[0, WALL_HEIGHT / 2, ROOM_SIZE / 2]} receiveShadow={!lite}>
        <boxGeometry args={[0.14, WALL_HEIGHT, ROOM_SIZE]} />
        <meshStandardMaterial color={theme.wall} roughness={0.82} metalness={0.04} />
      </mesh>
      {/* Right wall */}
      <mesh position={[ROOM_SIZE / 2, WALL_HEIGHT / 2, 0]} receiveShadow={!lite}>
        <boxGeometry args={[ROOM_SIZE, WALL_HEIGHT, 0.14]} />
        <meshStandardMaterial color={theme.wall} roughness={0.82} metalness={0.04} />
      </mesh>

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
            <meshStandardMaterial color={theme.emissive} emissive={theme.emissive} emissiveIntensity={4.2} toneMapped={false} />
          </mesh>
          <mesh position={[ROOM_SIZE / 2, WALL_HEIGHT - 0.02, 0.08]}>
            <boxGeometry args={[ROOM_SIZE * 0.96, 0.06, 0.06]} />
            <meshStandardMaterial color={theme.emissive} emissive={theme.emissive} emissiveIntensity={4.2} toneMapped={false} />
          </mesh>
          <mesh position={[0.08, 0.05, ROOM_SIZE / 2]}>
            <boxGeometry args={[0.06, 0.05, ROOM_SIZE * 0.96]} />
            <meshStandardMaterial color={theme.emissive} emissive={theme.emissive} emissiveIntensity={3.4} toneMapped={false} />
          </mesh>
          <mesh position={[ROOM_SIZE / 2, 0.05, 0.08]}>
            <boxGeometry args={[ROOM_SIZE * 0.96, 0.05, 0.06]} />
            <meshStandardMaterial color={theme.emissive} emissive={theme.emissive} emissiveIntensity={3.4} toneMapped={false} />
          </mesh>
          <mesh position={[0.08, WALL_HEIGHT / 2, 0.08]}>
            <boxGeometry args={[0.06, WALL_HEIGHT, 0.06]} />
            <meshStandardMaterial color={theme.emissive} emissive={theme.emissive} emissiveIntensity={3.8} toneMapped={false} />
          </mesh>
          {/* Outer floor edge glow so the cube silhouette reads */}
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[ROOM_SIZE / 2, 0.02, ROOM_SIZE - 0.04]}>
            <planeGeometry args={[ROOM_SIZE * 0.98, 0.08]} />
            <meshStandardMaterial color={theme.emissive} emissive={theme.emissive} emissiveIntensity={2.6} toneMapped={false} />
          </mesh>
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[ROOM_SIZE - 0.04, 0.02, ROOM_SIZE / 2]}>
            <planeGeometry args={[0.08, ROOM_SIZE * 0.98]} />
            <meshStandardMaterial color={theme.emissive} emissive={theme.emissive} emissiveIntensity={2.6} toneMapped={false} />
          </mesh>
        </>
      )}
    </group>
  );
}
