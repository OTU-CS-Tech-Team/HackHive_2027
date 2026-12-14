"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  Box3,
  BufferGeometry,
  Color,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  Object3D,
  Texture,
  Vector3,
  type Group,
  type InstancedMesh,
  type Material,
} from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { composeMatrix, mergeStaticGeometries, type Vec3Tuple } from "./geometryUtils";

const cache = new Map<string, Group>();
const pending = new Map<string, Promise<Group>>();
let sharedLoader: GLTFLoader | null = null;
let activeScopes = 0;

function getLoader() {
  if (!sharedLoader) {
    sharedLoader = new GLTFLoader();
    sharedLoader.setMeshoptDecoder(MeshoptDecoder);
  }
  return sharedLoader;
}

/**
 * Track active canvas mounts so cached GLTF geometries, materials, and embedded
 * textures are disposed when the last Three.js canvas unmounts.
 */
export function acquireGLTFScope(): () => void {
  activeScopes += 1;
  let released = false;
  return () => {
    if (released) return;
    released = true;
    activeScopes = Math.max(0, activeScopes - 1);
    if (activeScopes === 0) disposeGLTFCache();
  };
}

export function disposeGLTFCache() {
  for (const root of cache.values()) {
    disposeObjectTree(root);
  }
  cache.clear();
  pending.clear();
}

export function preloadGLTF(url: string): Promise<Group> {
  const hit = cache.get(url);
  if (hit) return Promise.resolve(hit);
  const inflight = pending.get(url);
  if (inflight) return inflight;
  const job = getLoader()
    .loadAsync(url)
    .then((gltf) => {
      gltf.scene.traverse((node) => {
        if (node instanceof Mesh) {
          node.castShadow = false;
          node.receiveShadow = false;
        }
      });
      cache.set(url, gltf.scene);
      pending.delete(url);
      return gltf.scene;
    })
    .catch((err) => {
      pending.delete(url);
      throw err;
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
  // Wrap in a group so R3F does not overwrite object.scale set by fitObject.
  return (
    <group position={position} rotation={rotation} scale={scale}>
      <primitive object={object} />
    </group>
  );
}

export type Recolor =
  | { kind: "gold" }
  | { kind: "warmGold" }
  | { kind: "bronze" }
  | { kind: "navy" }
  | { kind: "marble" }
  | { kind: "rope"; mode: "brass-red" | "black" }
  | { kind: "bench"; color: string; trim?: string }
  | { kind: "plant"; pot: string; foliage: string };

const GOLD = new Color("#c9a227");
const WARM_GOLD = new Color("#e8c547");
const BRONZE = new Color("#8a6a3a");
const NAVY = new Color("#1e3560");
const MARBLE = new Color("#c4bba8");

function applyMaterial(material: Material, mutate: (next: MeshStandardMaterial) => void): Material {
  const next = material.clone();
  if (next instanceof MeshStandardMaterial) mutate(next);
  return next;
}

/** Dispose materials cloned onto a prepared prop tree. */
export function disposeObjectMaterials(root: Object3D) {
  root.traverse((node) => {
    if (!(node instanceof Mesh)) return;
    const materials = Array.isArray(node.material) ? node.material : [node.material];
    for (const material of materials) material?.dispose?.();
  });
}

/** Dispose geometries, materials, and texture maps on a cached GLTF tree. */
export function disposeObjectTree(root: Object3D) {
  const textures = new Set<Texture>();
  root.traverse((node) => {
    if (!(node instanceof Mesh)) return;
    node.geometry?.dispose?.();
    const materials = Array.isArray(node.material) ? node.material : [node.material];
    for (const material of materials) {
      if (!material) continue;
      for (const value of Object.values(material)) {
        if (value instanceof Texture) textures.add(value);
      }
      material.dispose?.();
    }
  });
  for (const tex of textures) tex.dispose();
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
              next.emissiveIntensity = 0.65;
            } else {
              next.color.copy(GOLD);
              next.metalness = Math.max(next.metalness, 0.6);
            }
          });
        case "bronze":
          return applyMaterial(material, (next) => {
            next.color.copy(BRONZE);
            next.metalness = Math.max(next.metalness, 0.5);
            next.roughness = Math.min(next.roughness, 0.45);
          });
        case "navy":
          return applyMaterial(material, (next) => {
            if (name.includes("wood")) {
              next.color.set("#705147");
            } else if (name.includes("metal")) {
              next.color.copy(GOLD);
              next.metalness = 0.7;
            } else {
              next.color.copy(NAVY);
              next.emissive.copy(NAVY);
              next.emissiveIntensity = 0.18;
              next.map = null;
            }
          });
        case "marble":
          return applyMaterial(material, (next) => {
            next.color.copy(MARBLE);
            next.metalness = Math.min(next.metalness, 0.12);
            next.roughness = Math.max(next.roughness, 0.55);
            next.emissive.set("#d8d0c0");
            next.emissiveIntensity = 0.08;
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

/**
 * Normalize a model to an absolute world height/width from its bounding box.
 * Resets root scale before measuring so nested authoring scales stay consistent.
 */
export function fitObject(
  root: Object3D,
  {
    targetHeight,
    targetWidth,
    sitOnFloor = true,
  }: { targetHeight?: number; targetWidth?: number; sitOnFloor?: boolean },
): Object3D {
  const clone = root.clone(true);
  clone.scale.set(1, 1, 1);
  clone.position.set(0, 0, 0);
  clone.updateMatrixWorld(true);

  const box = new Box3().setFromObject(clone);
  const size = new Vector3();
  box.getSize(size);
  if (!Number.isFinite(size.x) || !Number.isFinite(size.y) || size.y < 1e-6) {
    return clone;
  }

  let factor = 1;
  if (targetHeight) factor = targetHeight / size.y;
  if (targetWidth) {
    const span = Math.max(size.x, size.z, 1e-6);
    const widthFactor = targetWidth / span;
    factor = targetHeight ? Math.min(factor, widthFactor) : widthFactor;
  }

  clone.scale.setScalar(factor);
  clone.updateMatrixWorld(true);

  if (sitOnFloor) {
    const fitted = new Box3().setFromObject(clone);
    clone.position.y -= fitted.min.y;
  }
  return clone;
}

export type GlbBucket = {
  geometry: BufferGeometry;
  material: Material;
};

function materialBucketKey(mat: Material): string {
  if (mat instanceof MeshStandardMaterial) {
    return [
      mat.color.getHexString(),
      mat.emissive.getHexString(),
      mat.emissiveIntensity.toFixed(2),
      mat.metalness.toFixed(1),
      mat.roughness.toFixed(1),
      mat.transparent ? "t" : "o",
      mat.opacity.toFixed(2),
      mat.side,
      mat.map?.uuid ?? "",
    ].join("|");
  }
  return mat.uuid;
}

/**
 * Bake a fitted, recolored GLB tree into minimal merged (geometry, material)
 * buckets — meshes that share an effective material collapse into 1 draw call.
 */
export function buildGlbBuckets(
  scene: Group,
  opts: {
    localRotation?: Vec3Tuple;
    recolor?: Recolor;
    targetHeight?: number;
    targetWidth?: number;
    sitOnFloor?: boolean;
  },
): GlbBucket[] {
  let root: Object3D = scene.clone(true);
  if (opts.localRotation) {
    root.rotation.set(...opts.localRotation);
    root.updateMatrixWorld(true);
  }
  if (opts.recolor) {
    const prev = root;
    root = recolorObject(root, opts.recolor);
    void prev;
  }
  if (opts.targetHeight != null || opts.targetWidth != null) {
    root = fitObject(root, {
      targetHeight: opts.targetHeight,
      targetWidth: opts.targetWidth,
      sitOnFloor: opts.sitOnFloor ?? true,
    });
  }
  root.updateMatrixWorld(true);

  const groups = new Map<string, { material: Material; parts: Array<{ geometry: BufferGeometry; matrix: Matrix4 }> }>();
  const extraMaterials: Material[] = [];

  root.traverse((node) => {
    if (!(node instanceof Mesh) || !node.geometry) return;
    const mat = Array.isArray(node.material) ? node.material[0] : node.material;
    if (!mat) return;
    const key = materialBucketKey(mat);
    const existing = groups.get(key);
    const worldMat = node.matrixWorld.clone();
    if (existing) {
      existing.parts.push({ geometry: node.geometry, matrix: worldMat });
      if (opts.recolor && mat !== existing.material) extraMaterials.push(mat);
    } else {
      // Clone material once if it wasn't already cloned by recolorObject so disposal is safe.
      const ownedMat = opts.recolor ? mat : mat.clone();
      groups.set(key, { material: ownedMat, parts: [{ geometry: node.geometry, matrix: worldMat }] });
    }
  });

  for (const m of extraMaterials) m.dispose();

  const buckets: GlbBucket[] = [];
  for (const { material, parts } of groups.values()) {
    const geometry = mergeStaticGeometries(parts);
    buckets.push({ geometry, material });
  }
  return buckets;
}

export function disposeGlbBuckets(buckets: GlbBucket[]) {
  for (const b of buckets) {
    b.geometry.dispose();
    b.material.dispose();
  }
}

export type GlbInstanceTransform = {
  position?: Vec3Tuple;
  rotation?: Vec3Tuple;
  scale?: number | Vec3Tuple;
};

type InstancedGlbProps = {
  url: string;
  instances: GlbInstanceTransform[];
  targetHeight?: number;
  targetWidth?: number;
  sitOnFloor?: boolean;
  recolor?: Recolor;
  localRotation?: Vec3Tuple;
  fallback?: ReactNode;
};

/** Render N placements of one GLB via GPU InstancedMesh (1 draw call per material bucket). */
export function InstancedGlb({
  url,
  instances,
  targetHeight,
  targetWidth,
  sitOnFloor = true,
  recolor,
  localRotation,
  fallback = null,
}: InstancedGlbProps) {
  const scene = useGLTF(url);
  const recolorKey = recolor ? JSON.stringify(recolor) : "";
  const rotationKey = localRotation ? localRotation.join(",") : "";
  const hasInstances = instances.length > 0;

  const buckets = useMemo(() => {
    if (!scene || !hasInstances) return null;
    return buildGlbBuckets(scene, { localRotation, recolor, targetHeight, targetWidth, sitOnFloor });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scene, recolorKey, targetHeight, targetWidth, sitOnFloor, rotationKey, hasInstances]);

  useEffect(() => {
    return () => {
      if (buckets) disposeGlbBuckets(buckets);
    };
  }, [buckets]);

  if (!buckets) return <>{fallback}</>;
  if (instances.length === 0) return null;

  return (
    <group>
      {buckets.map((bucket, idx) => (
        <InstancedBucketMesh key={idx} bucket={bucket} instances={instances} />
      ))}
    </group>
  );
}

function InstancedBucketMesh({
  bucket,
  instances,
}: {
  bucket: GlbBucket;
  instances: GlbInstanceTransform[];
}) {
  const ref = useRef<InstancedMesh>(null);
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    for (let i = 0; i < instances.length; i += 1) {
      const inst = instances[i];
      mesh.setMatrixAt(i, composeMatrix(inst.position, inst.rotation, inst.scale));
    }
    mesh.instanceMatrix.needsUpdate = true;
  }, [instances]);

  return (
    <instancedMesh
      ref={ref}
      args={[bucket.geometry, bucket.material, instances.length]}
      castShadow={false}
      receiveShadow={false}
      frustumCulled={false}
      raycast={() => null}
    />
  );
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
  localRotation?: [number, number, number];
  fallback?: ReactNode;
};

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
  const buckets = useMemo(() => {
    if (!scene) return null;
    return buildGlbBuckets(scene, { localRotation, recolor, targetHeight, targetWidth, sitOnFloor });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scene, recolorKey, targetHeight, targetWidth, sitOnFloor, rotationKey]);

  useEffect(() => {
    return () => {
      if (buckets) disposeGlbBuckets(buckets);
    };
  }, [buckets]);

  if (!buckets) return <>{fallback}</>;
  return (
    <group position={position} rotation={rotation} scale={scale}>
      {buckets.map((bucket, idx) => (
        <mesh
          key={idx}
          geometry={bucket.geometry}
          material={bucket.material}
          castShadow={false}
          receiveShadow={false}
          raycast={() => null}
        />
      ))}
    </group>
  );
}
