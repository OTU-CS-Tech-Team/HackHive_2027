"use client";

import { useEffect, useState } from "react";
import {
  Mesh,
  MeshStandardMaterial,
  Object3D,
  type Group,
  type Material,
} from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";

const cache = new Map<string, Group>();
const pending = new Map<string, Promise<Group>>();

export function preloadGLTF(url: string): Promise<Group> {
  const hit = cache.get(url);
  if (hit) return Promise.resolve(hit);
  const inflight = pending.get(url);
  if (inflight) return inflight;
  const loader = new GLTFLoader();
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

export function tintObject(root: Object3D, mode: "brass-red" | "black"): Object3D {
  const clone = root.clone(true);
  if (mode !== "black") return clone;
  clone.traverse((node) => {
    if (!(node instanceof Mesh)) return;
    const apply = (material: Material) => {
      const next = material.clone();
      if (next instanceof MeshStandardMaterial) {
        const name = (material.name || "").toLowerCase();
        if (name.includes("rope") || name.includes("velvet") || name.includes("cloth") || name.includes("red")) {
          next.color.set("#1a1a1e");
        } else {
          next.color.set("#2c2c32");
          next.metalness = Math.min(next.metalness, 0.45);
        }
      }
      return next;
    };
    node.material = Array.isArray(node.material) ? node.material.map(apply) : apply(node.material);
  });
  return clone;
}
