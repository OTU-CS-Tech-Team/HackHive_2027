"use client";

import { Canvas, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useState } from "react";
import type { ArchiveCollection } from "@/data/hackhive";
import { preloadGLTF } from "./gltf";
import { MuseumRoom } from "./MuseumRoom";
import { selectionPaintingsForYear } from "./paintings";
import { ROOM_ORDER, ROOM_THEMES, type MuseumYear } from "./roomThemes";

const PRELOAD_URLS = [
  "/museum/rooms/brass-rope-barrier.glb",
  "/museum/rooms/trophy.glb",
  "/museum/rooms/pedestal.glb",
  "/museum/rooms/chandelier.glb",
  "/museum/rooms/arch.glb",
  "/museum/rooms/frame-2024.glb",
  "/museum/rooms/frame-2026.glb",
  "/museum/rooms/bust.glb",
  "/museum/rooms/sconce.glb",
  "/museum/rooms/banner.glb",
  "/museum/rooms/bench-1.glb",
  "/museum/rooms/plant-1.glb",
  "/museum/rooms/plant-2.glb",
  "/museum/rooms/plant-3.glb",
  "/museum/rooms/spotlight-2026.glb",
];

export type RoomsCanvasProps = {
  collections: ArchiveCollection[];
  hoveredYear: MuseumYear | null;
  compact: boolean;
  /** Freeze frames when prefers-reduced-motion. */
  reducedMotion: boolean;
  className?: string;
};

/** World positions for the Figma inverted-triangle layout (one shared scene). */
export const ROOM_WORLD: Record<MuseumYear, { position: [number, number, number]; scale: number }> = {
  // Top-left / top-right sit further from the camera; bottom room sits closer.
  2024: { position: [-3.6, 1.15, -1.4], scale: 0.9 },
  2026: { position: [3.6, 1.2, -1.2], scale: 0.9 },
  2025: { position: [0.15, -0.85, 2.35], scale: 1 },
};

/** Single WebGL canvas hosting all three rooms on the selection screen. */
export default function RoomsCanvas({ collections, hoveredYear, compact, reducedMotion, className }: RoomsCanvasProps) {
  const dpr = compact ? ([1, 1.25] as [number, number]) : ([1, 1.75] as [number, number]);

  return (
    <Canvas
      className={className}
      dpr={dpr}
      gl={{ antialias: !compact, alpha: true, powerPreference: "high-performance" }}
      camera={{ position: [9.5, 8.8, 9.5], fov: compact ? 40 : 34, near: 0.1, far: 120 }}
      frameloop={reducedMotion ? "demand" : "always"}
      style={{ width: "100%", height: "100%", touchAction: "none" }}
      onCreated={({ gl, camera }) => {
        gl.setClearColor(0x000000, 0);
        camera.lookAt(0, 0.15, 0);
        camera.updateProjectionMatrix();
        for (const url of PRELOAD_URLS) void preloadGLTF(url);
      }}
    >
      <CameraAim />
      <ambientLight intensity={0.6} />
      <directionalLight position={[6, 10, 4]} intensity={1.15} color="#fff6e0" />
      <hemisphereLight args={["#b0c4de", "#1a1010", 0.5]} />
      {ROOM_ORDER.map((year) => {
        const theme = ROOM_THEMES[year];
        const place = ROOM_WORLD[year];
        return (
          <MuseumRoom
            key={year}
            theme={theme}
            paintings={selectionPaintingsForYear(collections, year)}
            lifted={hoveredYear === year && !reducedMotion}
            compact={compact}
            position={place.position}
            scale={place.scale}
          />
        );
      })}
    </Canvas>
  );
}

function CameraAim() {
  const { camera } = useThree();
  useEffect(() => {
    camera.lookAt(0, 0.15, 0);
    camera.updateProjectionMatrix();
  }, [camera]);
  return null;
}

/** Suggested framing for a single room — year routes can extend with orbit. */
export function useRoomCameraTarget(year: MuseumYear) {
  return useMemo(
    () => ({
      room: ROOM_WORLD[year],
      theme: ROOM_THEMES[year],
      camera: {
        position: [4.6, 3.8, 4.6] as [number, number, number],
        lookAt: ROOM_WORLD[year].position,
        fov: 40,
      },
    }),
    [year],
  );
}

export function useCompactRooms() {
  const [compact, setCompact] = useState(false);
  useEffect(() => {
    const query = window.matchMedia("(max-width: 720px)");
    const sync = () => setCompact(query.matches);
    sync();
    query.addEventListener("change", sync);
    return () => query.removeEventListener("change", sync);
  }, []);
  return compact;
}
