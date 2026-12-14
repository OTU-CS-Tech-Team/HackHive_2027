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
import { isoCubeHexCornerTuples } from "./roomHexMath";
import { ROOM_ORDER, ROOM_THEMES, ROOM_WORLD, type MuseumYear } from "./roomThemes";

export { ROOM_WORLD };

const PRELOAD_URLS = [
  "/museum/rooms/brass-rope-barrier.glb",
  "/museum/rooms/trophy.glb",
  "/museum/rooms/pedestal.glb",
  "/museum/rooms/chandelier.glb",
  "/museum/rooms/frame-2024.glb",
  "/museum/rooms/frame-2026.glb",
  "/museum/rooms/bust.glb",
  "/museum/rooms/sconce.glb",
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

/** Slack for hover lift / outline — rooms themselves tile flush (no floor discs). */
const ROOM_PAD = 0.12;
/**
 * Landscape / square: fraction of the usable canvas filled by the painted hex
 * hull on the limiting axis.
 */
const CLUSTER_FILL = 0.92;
/**
 * Portrait: fit by width with ~6% margin each side (cluster spans ~88% of canvas
 * width). Height letterboxes so phones never clip left/right.
 */
const PORTRAIT_WIDTH_FILL = 0.88;
/** Nudge frustum midY so the painted hull centres in portrait (negative = lift). */
const MID_Y_NUDGE = -0.02;

/**
 * World-space corners of the painted honeycomb hull (each room’s iso-cube
 * silhouette), not the axis-aligned box. Using AABB after sinking 2025 would
 * inflate empty space and over-zoom the frustum.
 */
export function clusterHullCorners(): Vector3[] {
  const corners: Vector3[] = [];
  for (const year of ROOM_ORDER) {
    const { position: p, scale } = ROOM_WORLD[year];
    const size = ROOM_SIZE * scale;
    for (const [lx, ly, lz] of isoCubeHexCornerTuples(size)) {
      corners.push(new Vector3(p[0] + lx, p[1] + ly, p[2] + lz));
    }
    // Small pad so hover lift / outline stays inside the frustum.
    corners.push(new Vector3(p[0], p[1] + size + ROOM_PAD, p[2]));
  }
  return corners;
}

/** Axis-aligned world bounds of the painted cluster hull (legacy export). */
export function clusterWorldBox(): Box3 {
  const box = new Box3();
  for (const corner of clusterHullCorners()) {
    box.expandByPoint(corner);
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
        camera={{ position: [10, 10, 10], near: 0.1, far: 80, zoom: 48 }}
        frameloop={visible ? "demand" : "never"}
        style={{ width: "100%", height: "100%", touchAction: "none" }}
        onCreated={({ gl, camera, invalidate }) => {
          gl.setClearColor(0x000000, 0);
          // Placeholder until FitCamera replaces this with exact (+1,+1,+1) framing.
          camera.position.set(10, 10, 10);
          camera.lookAt(0, 0, 0);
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
 * Fit an orthographic camera so the painted hex hull fills CLUSTER_FILL of the
 * limiting canvas axis. Uses a `manual` camera so R3F does not clobber the
 * frustum back to ±size/2 on resize.
 */
function FitCamera() {
  const { size, set, invalidate } = useThree();

  useLayoutEffect(() => {
    const aspect = size.width / Math.max(size.height, 1);
    const hull = clusterHullCorners();
    const center = new Vector3();
    for (const p of hull) center.add(p);
    center.multiplyScalar(1 / Math.max(hull.length, 1));

    const cam = new OrthographicCamera(-1, 1, 1, -1, 0.1, 100);
    // R3F flag — skip updateCamera's ±size/2 frustum reset.
    (cam as OrthographicCamera & { manual?: boolean }).manual = true;
    // Exact (+1,+1,+1) isometric — any lookAt Y nudge skews the projection so
    // equal-depth hex silhouettes no longer tile and rooms appear nested.
    cam.position.set(center.x + 10, center.y + 10, center.z + 10);
    cam.lookAt(center.x, center.y, center.z);
    cam.up.set(0, 1, 0);
    cam.updateMatrixWorld(true);

    const inv = cam.matrixWorldInverse;
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const corner of hull) {
      const v = corner.clone().applyMatrix4(inv);
      minX = Math.min(minX, v.x);
      maxX = Math.max(maxX, v.x);
      minY = Math.min(minY, v.y);
      maxY = Math.max(maxY, v.y);
    }

    const rawW = Math.max(maxX - minX, 0.01);
    const rawH = Math.max(maxY - minY, 0.01);
    let halfW: number;
    let halfH: number;
    if (aspect < 1) {
      // Portrait — width-limited with ~6% side margins.
      halfW = rawW / (2 * PORTRAIT_WIDTH_FILL);
      halfH = halfW / aspect;
    } else {
      halfW = rawW / (2 * CLUSTER_FILL);
      halfH = rawH / (2 * CLUSTER_FILL);
      if (halfW / halfH < aspect) {
        halfW = halfH * aspect;
      } else {
        halfH = halfW / aspect;
      }
    }

    const midX = (minX + maxX) / 2;
    const midY = (minY + maxY) / 2 + MID_Y_NUDGE * 2 * halfH;
    cam.zoom = 1;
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
