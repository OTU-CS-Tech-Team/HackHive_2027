"use client";

import { Canvas, useThree } from "@react-three/fiber";
import { useRouter } from "next/navigation";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Box3, OrthographicCamera, Vector3 } from "three";
import type { ArchiveCollection } from "@/data/hackhive";
import { preloadGLTF } from "./gltf";
import { museumYearHref } from "./museumNav";
import { MuseumRoom, ROOM_SIZE } from "./MuseumRoom";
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
 * Equal-scale inverted triangle (Figma 23:4).
 * Spacing keeps walls from intersecting while the cluster still reads as joined.
 */
export const ROOM_WORLD: Record<MuseumYear, { position: [number, number, number]; scale: number }> = {
  // Compensate isometric (+x,+y,+z) skew so 2024/2026 share a screen row (Figma inverted triangle).
  2024: { position: [-2.9, 1.0, -1.1], scale: 1 },
  2026: { position: [2.9, 1.9, -1.1], scale: 1 },
  2025: { position: [0, -2.25, 1.9], scale: 1 },
};

const HALF = ROOM_SIZE / 2;
/** World-space padding around each room cube for glow discs / lift. */
const ROOM_PAD = 0.55;
const FRUSTUM_PAD = 1.2;

/** Axis-aligned world bounds of the three-room cluster. */
export function clusterWorldBox(): Box3 {
  const box = new Box3();
  for (const year of ROOM_ORDER) {
    const { position: p, scale } = ROOM_WORLD[year];
    const extent = (HALF + ROOM_PAD) * scale;
    box.expandByPoint(new Vector3(p[0] - extent, p[1] - 0.15, p[2] - extent));
    box.expandByPoint(new Vector3(p[0] + extent, p[1] + ROOM_SIZE * scale + 0.35, p[2] + extent));
  }
  return box;
}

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
          camera.lookAt(0, 0.15, 0.25);
          camera.updateProjectionMatrix();
          invalidate();
          for (const url of PRELOAD_URLS) void preloadGLTF(url).then(() => invalidate());
        }}
        onPointerMissed={() => onHoverYear(null)}
      >
        <FitCamera />
        <InvalidateOnHover hoveredYear={hoveredYear} />
        <ambientLight intensity={1.05} color="#fff6ea" />
        <directionalLight position={[5, 12, 6]} intensity={1.55} color="#fffaf0" />
        <hemisphereLight args={["#d4e0f2", "#3a2418", 0.65]} />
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

/**
 * Fit an orthographic camera so the cluster AABB is fully visible in BOTH
 * width and height for the current canvas aspect (fixes phone/tablet cropping).
 */
function FitCamera() {
  const { size, set, invalidate } = useThree();

  useLayoutEffect(() => {
    const aspect = size.width / Math.max(size.height, 1);
    const world = clusterWorldBox();
    const center = new Vector3();
    world.getCenter(center);

    const cam = new OrthographicCamera(-1, 1, 1, -1, 0.1, 100);
    cam.position.set(center.x + 10.4, center.y + 10.1, center.z + 10.4);
    cam.lookAt(center.x, center.y + 0.05, center.z + 0.1);
    cam.updateMatrixWorld(true);

    const inv = cam.matrixWorldInverse;
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    const corners = [
      new Vector3(world.min.x, world.min.y, world.min.z),
      new Vector3(world.min.x, world.min.y, world.max.z),
      new Vector3(world.min.x, world.max.y, world.min.z),
      new Vector3(world.min.x, world.max.y, world.max.z),
      new Vector3(world.max.x, world.min.y, world.min.z),
      new Vector3(world.max.x, world.min.y, world.max.z),
      new Vector3(world.max.x, world.max.y, world.min.z),
      new Vector3(world.max.x, world.max.y, world.max.z),
    ];
    for (const corner of corners) {
      const v = corner.applyMatrix4(inv);
      minX = Math.min(minX, v.x);
      maxX = Math.max(maxX, v.x);
      minY = Math.min(minY, v.y);
      maxY = Math.max(maxY, v.y);
    }

    const contentW = Math.max(maxX - minX, 0.01) * FRUSTUM_PAD;
    const contentH = Math.max(maxY - minY, 0.01) * FRUSTUM_PAD;
    let halfW = contentW / 2;
    let halfH = contentH / 2;
    if (halfW / halfH < aspect) {
      halfW = halfH * aspect;
    } else {
      halfH = halfW / aspect;
    }

    const midX = (minX + maxX) / 2;
    const midY = (minY + maxY) / 2;
    cam.left = midX - halfW;
    cam.right = midX + halfW;
    cam.top = midY + halfH;
    cam.bottom = midY - halfH;
    cam.updateProjectionMatrix();
    set({ camera: cam });
    invalidate();
  }, [size.width, size.height, set, invalidate]);

  return null;
}
