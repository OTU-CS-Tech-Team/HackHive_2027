"use client";

import { useMemo } from "react";
import { CanvasTexture, RepeatWrapping, SRGBColorSpace } from "three";
import { ROOM_SIZE, WALL_HEIGHT, type YearTheme } from "./themes";

function marbleTexture(base: string, vein: string, glossy: boolean) {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, size, size);
  ctx.strokeStyle = vein;
  ctx.globalAlpha = glossy ? 0.45 : 0.28;
  ctx.lineWidth = 1.5;
  for (let i = 0; i < 18; i += 1) {
    ctx.beginPath();
    ctx.moveTo(Math.random() * size, Math.random() * size);
    for (let j = 0; j < 4; j += 1) {
      ctx.quadraticCurveTo(
        Math.random() * size,
        Math.random() * size,
        Math.random() * size,
        Math.random() * size,
      );
    }
    ctx.stroke();
  }
  if (glossy) {
    ctx.globalAlpha = 0.12;
    ctx.fillStyle = "#ffffff";
    for (let i = 0; i < 40; i += 1) {
      ctx.fillRect(Math.random() * size, Math.random() * size, 2, 2);
    }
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
    return marbleTexture(theme.floor, theme.floorVein, theme.year !== 2025);
  }, [theme.floor, theme.floorVein, theme.year]);

  const tileMap = useMemo(() => {
    if (typeof document === "undefined" || theme.year !== 2026) return null;
    const size = 128;
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.fillStyle = theme.floor;
    ctx.fillRect(0, 0, size, size);
    ctx.strokeStyle = theme.floorVein;
    ctx.lineWidth = 3;
    ctx.strokeRect(1, 1, size - 2, size - 2);
    const texture = new CanvasTexture(canvas);
    texture.colorSpace = SRGBColorSpace;
    texture.wrapS = texture.wrapT = RepeatWrapping;
    texture.repeat.set(6, 6);
    return texture;
  }, [theme.floor, theme.floorVein, theme.year]);

  const floorTexture = theme.year === 2026 ? tileMap : floorMap;

  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[ROOM_SIZE / 2, 0, ROOM_SIZE / 2]} receiveShadow={!lite}>
        <planeGeometry args={[ROOM_SIZE, ROOM_SIZE]} />
        <meshStandardMaterial
          color={theme.floor}
          map={floorTexture ?? undefined}
          roughness={theme.year === 2025 ? 0.18 : 0.22}
          metalness={theme.year === 2026 ? 0.35 : 0.15}
          envMapIntensity={0.8}
        />
      </mesh>

      {/* Left wall */}
      <mesh position={[0, WALL_HEIGHT / 2, ROOM_SIZE / 2]} receiveShadow={!lite}>
        <boxGeometry args={[0.12, WALL_HEIGHT, ROOM_SIZE]} />
        <meshStandardMaterial color={theme.wall} roughness={0.85} metalness={0.05} />
      </mesh>
      {/* Right wall */}
      <mesh position={[ROOM_SIZE / 2, WALL_HEIGHT / 2, 0]} receiveShadow={!lite}>
        <boxGeometry args={[ROOM_SIZE, WALL_HEIGHT, 0.12]} />
        <meshStandardMaterial color={theme.wall} roughness={0.85} metalness={0.05} />
      </mesh>

      {/* Crown / base trim */}
      <mesh position={[0.08, WALL_HEIGHT - 0.08, ROOM_SIZE / 2]}>
        <boxGeometry args={[0.08, 0.16, ROOM_SIZE]} />
        <meshStandardMaterial color={theme.trim} metalness={0.7} roughness={0.35} />
      </mesh>
      <mesh position={[ROOM_SIZE / 2, WALL_HEIGHT - 0.08, 0.08]}>
        <boxGeometry args={[ROOM_SIZE, 0.16, 0.08]} />
        <meshStandardMaterial color={theme.trim} metalness={0.7} roughness={0.35} />
      </mesh>
      <mesh position={[0.08, 0.06, ROOM_SIZE / 2]}>
        <boxGeometry args={[0.1, 0.12, ROOM_SIZE]} />
        <meshStandardMaterial color={theme.trim} metalness={0.55} roughness={0.4} />
      </mesh>
      <mesh position={[ROOM_SIZE / 2, 0.06, 0.08]}>
        <boxGeometry args={[ROOM_SIZE, 0.12, 0.1]} />
        <meshStandardMaterial color={theme.trim} metalness={0.55} roughness={0.4} />
      </mesh>

      {theme.lightStyle === "glow-strips" && (
        <>
          <mesh position={[0.07, WALL_HEIGHT - 0.02, ROOM_SIZE / 2]}>
            <boxGeometry args={[0.04, 0.04, ROOM_SIZE * 0.96]} />
            <meshStandardMaterial color={theme.emissive} emissive={theme.emissive} emissiveIntensity={2.2} toneMapped={false} />
          </mesh>
          <mesh position={[ROOM_SIZE / 2, WALL_HEIGHT - 0.02, 0.07]}>
            <boxGeometry args={[ROOM_SIZE * 0.96, 0.04, 0.04]} />
            <meshStandardMaterial color={theme.emissive} emissive={theme.emissive} emissiveIntensity={2.2} toneMapped={false} />
          </mesh>
          <mesh position={[0.07, 0.04, ROOM_SIZE / 2]}>
            <boxGeometry args={[0.04, 0.03, ROOM_SIZE * 0.96]} />
            <meshStandardMaterial color={theme.emissive} emissive={theme.emissive} emissiveIntensity={1.6} toneMapped={false} />
          </mesh>
          <mesh position={[ROOM_SIZE / 2, 0.04, 0.07]}>
            <boxGeometry args={[ROOM_SIZE * 0.96, 0.03, 0.04]} />
            <meshStandardMaterial color={theme.emissive} emissive={theme.emissive} emissiveIntensity={1.6} toneMapped={false} />
          </mesh>
          {/* Corner vertical strip */}
          <mesh position={[0.07, WALL_HEIGHT / 2, 0.07]}>
            <boxGeometry args={[0.04, WALL_HEIGHT, 0.04]} />
            <meshStandardMaterial color={theme.emissive} emissive={theme.emissive} emissiveIntensity={2} toneMapped={false} />
          </mesh>
        </>
      )}
    </group>
  );
}
