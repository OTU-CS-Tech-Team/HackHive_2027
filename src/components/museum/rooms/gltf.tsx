"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import {
  Box3,
  Color,
  Mesh,
  MeshStandardMaterial,
  Object3D,
  Vector3,
  type Group,
  type Material,
} from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";

const cache = new Map<string, Group>();
const pending = new Map<string, Promise<Group>>();

function createLoader() {
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  return loader;
}

export function preloadGLTF(url: string): Promise<Group> {
  const hit = cache.get(url);
  if (hit) return Promise.resolve(hit);
  const inflight = pending.get(url);
  if (inflight) return inflight;
  const loader = createLoader();
  const job = loader.loadAsync(url).then((gltf) => {
    const root = gltf.scene;
    cache.set(url, root);
    pending.delete(url);
    return root;
  });
  pending.set(url, job);
  return job;
}

export function useGLTF(url: string): Group | null {
  const [scene, setScene] = useState<Group | null>(() => cache.get(url) ?? null);
  useEffect(() => {
    let alive = true;
    preloadGLTF(url)
      .then((root) => {
        if (alive) setScene(root);
      })
      .catch(() => {
        if (alive) setScene(null);
      });
    return () => {
      alive = false;
    };
  }, [url]);
  return scene;
}

export function Clone({
  object,
  position,
  rotation,
  scale = 1,
}: {
  object: Object3D;
  position?: [number, number, number];
  rotation?: [number, number, number];
  scale?: number | [number, number, number];
}) {
  return <primitive object={object} position={position} rotation={rotation} scale={scale} />;
}

export type Recolor =
  | { kind: "gold" }
  | { kind: "warmGold" }
  | { kind: "bronze" }
  | { kind: "navy" }
  | { kind: "rope"; mode: "brass-red" | "black" }
  | { kind: "bench"; color: string; trim?: string }
  | { kind: "plant"; pot: string; foliage: string };

const GOLD = new Color("#c9a227");
const WARM_GOLD = new Color("#e8c547");
const BRONZE = new Color("#8a6a3a");
const NAVY = new Color("#152238");

function applyMaterial(material: Material, mutate: (next: MeshStandardMaterial) => void): Material {
  const next = material.clone();
  if (next instanceof MeshStandardMaterial) mutate(next);
  return next;
}

export function recolorObject(root: Object3D, recolor: Recolor): Object3D {
  const clone = root.clone(true);
  clone.traverse((node) => {
    if (!(node instanceof Mesh)) return;
    const name = `${node.name} ${Array.isArray(node.material) ? node.material.map((m) => m.name).join(" ") : node.material?.name || ""}`.toLowerCase();

    const mapOne = (material: Material) => {
      switch (recolor.kind) {
        case "gold":
          return applyMaterial(material, (next) => {
            next.color.copy(GOLD);
            next.metalness = Math.max(next.metalness, 0.55);
            next.roughness = Math.min(next.roughness, 0.4);
            next.map = null;
          });
        case "warmGold":
          return applyMaterial(material, (next) => {
            const isShade =
              name.includes("shade") ||
              name.includes("glass") ||
              name.includes("lamp") ||
              name.includes("bulb") ||
              next.emissive.getHex() > 0 ||
              next.transparent;
            if (isShade) {
              next.color.copy(WARM_GOLD);
              next.emissive.copy(WARM_GOLD);
              next.emissiveIntensity = 0.55;
            } else {
              next.color.copy(GOLD);
              next.metalness = Math.max(next.metalness, 0.6);
            }
            next.map = null;
          });
        case "bronze":
          return applyMaterial(material, (next) => {
            next.color.copy(BRONZE);
            next.metalness = Math.max(next.metalness, 0.5);
            next.roughness = Math.min(next.roughness, 0.45);
            next.map = null;
          });
        case "navy":
          return applyMaterial(material, (next) => {
            const isMetal = name.includes("metal") || name.includes("wood") || next.metalness > 0.5;
            if (isMetal && name.includes("wood")) {
              next.color.set("#705147");
            } else if (isMetal && name.includes("metal")) {
              next.color.copy(GOLD);
              next.metalness = 0.7;
            } else {
              next.color.copy(NAVY);
            }
            next.map = null;
          });
        case "rope":
          return applyMaterial(material, (next) => {
            if (recolor.mode !== "black") return;
            if (name.includes("rope") || name.includes("velvet") || name.includes("cloth") || name.includes("red")) {
              next.color.set("#1a1a1e");
            } else {
              next.color.set("#2c2c32");
              next.metalness = Math.min(next.metalness, 0.45);
            }
          });
        case "bench":
          return applyMaterial(material, (next) => {
            if (name.includes("metal") || name.includes("leg") || name.includes("trim")) {
              next.color.set(recolor.trim ?? "#c9a227");
              next.metalness = 0.55;
            } else {
              next.color.set(recolor.color);
            }
            next.map = null;
          });
        case "plant":
          return applyMaterial(material, (next) => {
            const isFoliage =
              name.includes("leaf") ||
              name.includes("foliage") ||
              name.includes("plant") ||
              name.includes("bush") ||
              (next.color.g > next.color.r && next.color.g > next.color.b);
            next.color.set(isFoliage ? recolor.foliage : recolor.pot);
            next.map = null;
          });
        default: {
          const _exhaustive: never = recolor;
          void _exhaustive;
          return material;
        }
      }
    };

    node.material = Array.isArray(node.material) ? node.material.map(mapOne) : mapOne(node.material);
  });
  return clone;
}

/** Legacy rope tint helper. */
export function tintObject(root: Object3D, mode: "brass-red" | "black"): Object3D {
  return recolorObject(root, { kind: "rope", mode });
}

/** Fit a model so its longest axis matches `size`, sitting on y=0 by default. */
export function fitObject(
  root: Object3D,
  {
    targetHeight,
    targetWidth,
    sitOnFloor = true,
  }: { targetHeight?: number; targetWidth?: number; sitOnFloor?: boolean },
): Object3D {
  const clone = root.clone(true);
  clone.updateMatrixWorld(true);
  const box = new Box3().setFromObject(clone);
  const size = new Vector3();
  box.getSize(size);
  let scale = 1;
  if (targetHeight && size.y > 1e-4) scale = targetHeight / size.y;
  if (targetWidth && size.x > 1e-4) {
    const widthScale = targetWidth / Math.max(size.x, size.z);
    scale = targetHeight ? Math.min(scale, widthScale) : widthScale;
  }
  clone.scale.multiplyScalar(scale);
  clone.updateMatrixWorld(true);
  if (sitOnFloor) {
    const fitted = new Box3().setFromObject(clone);
    clone.position.y -= fitted.min.y;
  }
  return clone;
}

type GlbPropProps = {
  url: string;
  position?: [number, number, number];
  rotation?: [number, number, number];
  scale?: number | [number, number, number];
  targetHeight?: number;
  targetWidth?: number;
  sitOnFloor?: boolean;
  recolor?: Recolor;
  /** Extra local transform after fit (e.g. frame upright rotation baked in). */
  localRotation?: [number, number, number];
  fallback?: ReactNode;
};

/**
 * Load → optional recolor → optional fit → render. Falls back while loading / on error.
 */
export function GlbProp({
  url,
  position = [0, 0, 0],
  rotation = [0, 0, 0],
  scale = 1,
  targetHeight,
  targetWidth,
  sitOnFloor = true,
  recolor,
  localRotation,
  fallback = null,
}: GlbPropProps) {
  const scene = useGLTF(url);
  const recolorKey = recolor ? JSON.stringify(recolor) : "";
  const rotationKey = localRotation ? localRotation.join(",") : "";
  const prepared = useMemo(() => {
    if (!scene) return null;
    let root: Object3D = scene;
    if (localRotation) {
      root = scene.clone(true);
      root.rotation.set(...localRotation);
      root.updateMatrixWorld(true);
    }
    if (recolor) root = recolorObject(root, recolor);
    else root = root.clone(true);
    if (targetHeight != null || targetWidth != null) {
      root = fitObject(root, { targetHeight, targetWidth, sitOnFloor });
    }
    return root;
    // recolorKey / rotationKey stand in for object/array identity
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scene, recolorKey, targetHeight, targetWidth, sitOnFloor, rotationKey]);

  if (!prepared) return <>{fallback}</>;
  return <Clone object={prepared} position={position} rotation={rotation} scale={scale} />;
}
