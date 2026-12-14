"use client";

import { Canvas, useThree } from "@react-three/fiber";
import { useRouter } from "next/navigation";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { OrthographicCamera } from "three";
import type { ArchiveCollection } from "@/data/hackhive";
import { preloadGLTF } from "./gltf";
import { museumYearHref } from "./museumNav";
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
  onHoverYear: (year: MuseumYear | null) => void;
  compact: boolean;
  className?: string;
};

/**
 * Equal-scale tight cluster matching Figma 23:4 inverted triangle.
 * Same scale for every room so 2025 is not larger than its siblings.
 */
export const ROOM_WORLD: Record<MuseumYear, { position: [number, number, number]; scale: number }> = {
  // Flat-ish inverted triangle — keep Z close so perspective doesn't enlarge 2025.
  2024: { position: [-2.7, 1.35, -0.35], scale: 1 },
  2026: { position: [2.7, 1.35, -0.35], scale: 1 },
  2025: { position: [0, -1.7, 1.15], scale: 1 },
};

/** Single WebGL canvas hosting all three rooms on the selection screen. */
export default function RoomsCanvas({
  collections,
  hoveredYear,
  onHoverYear,
  compact,
  className,
}: RoomsCanvasProps) {
  const router = useRouter();
  const wrapRef = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(true);
  const dpr = compact ? ([1, 1.25] as [number, number]) : ([1, 1.6] as [number, number]);

  useEffect(() => {
    const node = wrapRef.current;
    if (!node || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      ([entry]) => setVisible(entry.isIntersecting),
      { threshold: 0.05 },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  const paintings = useMemo(
    () => Object.fromEntries(ROOM_ORDER.map((year) => [year, selectionPaintingsForYear(collections, year)])) as Record<
      MuseumYear,
      ReturnType<typeof selectionPaintingsForYear>
    >,
    [collections],
  );

  return (
    <div ref={wrapRef} className={className} style={{ width: "100%", height: "100%" }}>
      <Canvas
        dpr={dpr}
        gl={{ antialias: !compact, alpha: true, powerPreference: "high-performance" }}
        orthographic
        camera={{ position: [11, 10.5, 11], near: 0.1, far: 80, zoom: 48 }}
        frameloop={visible ? "demand" : "never"}
        style={{ width: "100%", height: "100%", touchAction: "none" }}
        onCreated={({ gl, camera, invalidate }) => {
          gl.setClearColor(0x000000, 0);
          camera.lookAt(0, 0.2, 0.2);
          camera.updateProjectionMatrix();
          invalidate();
          for (const url of PRELOAD_URLS) void preloadGLTF(url).then(() => invalidate());
        }}
        onPointerMissed={() => onHoverYear(null)}
      >
        <FitCamera compact={compact} />
        <InvalidateOnHover hoveredYear={hoveredYear} />
        {/* Few shared lights — room glow is emissive discs, not 15 point lights */}
        <ambientLight intensity={0.85} color="#fff4e6" />
        <directionalLight position={[5, 12, 6]} intensity={1.35} color="#fff8ee" />
        <hemisphereLight args={["#c8d6ea", "#2a1810", 0.55]} />
        {ROOM_ORDER.map((year) => {
          const place = ROOM_WORLD[year];
          return (
            <MuseumRoom
              key={year}
              year={year}
              theme={ROOM_THEMES[year]}
              paintings={paintings[year]}
              lifted={hoveredYear === year}
              compact={compact}
              position={place.position}
              scale={place.scale}
              onHover={onHoverYear}
              onSelect={(selected) => router.push(museumYearHref(selected))}
            />
          );
        })}
      </Canvas>
    </div>
  );
}

function InvalidateOnHover({ hoveredYear }: { hoveredYear: MuseumYear | null }) {
  const { invalidate } = useThree();
  useEffect(() => {
    invalidate();
    // Keep invalidating briefly while lift lerps
    let frames = 0;
    let id = 0;
    const tick = () => {
      invalidate();
      frames += 1;
      if (frames < 24) id = requestAnimationFrame(tick);
    };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, [hoveredYear, invalidate]);
  return null;
}

/** Frame the whole equal-scale cluster for the current aspect ratio. */
function FitCamera({ compact }: { compact: boolean }) {
  const { size, set, invalidate } = useThree();

  useLayoutEffect(() => {
    const aspect = size.width / Math.max(size.height, 1);
    // Orthographic framing — equal visual size for all three rooms.
    const viewHeight = compact ? 12.4 : aspect < 1.05 ? 11.6 : 10.4;
    const halfH = viewHeight / 2;
    const halfW = (viewHeight * aspect) / 2;
    const next = new OrthographicCamera(-halfW, halfW, halfH, -halfH, 0.1, 80);
    next.position.set(10.5, 10.2, 10.5);
    next.lookAt(0, 0.1, 0.2);
    next.updateProjectionMatrix();
    set({ camera: next });
    invalidate();
  }, [size.width, size.height, compact, set, invalidate]);

  return null;
}
