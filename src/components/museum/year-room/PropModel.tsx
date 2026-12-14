"use client";

import { useEffect, useMemo } from "react";
import { useLoader, useThree } from "@react-three/fiber";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { KTX2Loader } from "three/examples/jsm/loaders/KTX2Loader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import type { Material, Mesh, MeshStandardMaterial, Object3D, WebGLRenderer } from "three";

type PropModelProps = {
  src: string;
  position?: [number, number, number];
  rotation?: [number, number, number];
  scale?: number | [number, number, number];
  color?: string;
  metalness?: number;
  roughness?: number;
  /** Force glass-like transparent materials for vitrines. */
  glass?: boolean;
};

let ktx2Loader: KTX2Loader | null = null;

function getKtx2(renderer: WebGLRenderer) {
  if (!ktx2Loader) {
    ktx2Loader = new KTX2Loader().setTranscoderPath("/museum/basis/");
  }
  ktx2Loader.detectSupport(renderer);
  return ktx2Loader;
}

function tint(
  material: MeshStandardMaterial,
  opts: { color?: string; metalness?: number; roughness?: number; glass?: boolean },
) {
  const next = material.clone() as MeshStandardMaterial;
  if (opts.glass) {
    const name = (material.name || "").toLowerCase();
    const luminance = next.color ? (next.color.r + next.color.g + next.color.b) / 3 : 1;
    const looksFrame =
      name.includes("metal") ||
      name.includes("wood") ||
      name.includes("frame") ||
      name.includes("brass") ||
      name.includes("bronze") ||
      luminance < 0.35;
    if (!looksFrame) {
      next.transparent = true;
      next.opacity = 0.32;
      next.roughness = 0.06;
      next.metalness = 0.08;
      next.color.set("#d8e8f4");
      next.depthWrite = false;
    } else {
      next.metalness = 0.78;
      next.roughness = 0.32;
      if (opts.color && next.color) next.color.set(opts.color);
    }
    return next;
  }
  if (opts.color && next.color) {
    next.color.set(opts.color);
    // Rope/fabric GLBs often keep vertex colours — force the tint through.
    if ("vertexColors" in next) next.vertexColors = false;
    if (next.map) next.map = null;
  }
  if (typeof opts.metalness === "number" && "metalness" in next) next.metalness = opts.metalness;
  if (typeof opts.roughness === "number" && "roughness" in next) next.roughness = opts.roughness;
  return next;
}

function disposeMaterials(root: Object3D) {
  root.traverse((node: Object3D) => {
    const mesh = node as Mesh;
    if (!mesh.isMesh) return;
    const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const material of materials) {
      const std = material as MeshStandardMaterial;
      std.map?.dispose();
      std.normalMap?.dispose();
      std.roughnessMap?.dispose();
      std.metalnessMap?.dispose();
      std.emissiveMap?.dispose();
      (material as Material).dispose();
    }
  });
}

/** Load a public GLB once and drop a tinted clone into the scene. */
export default function PropModel({
  src,
  position = [0, 0, 0],
  rotation = [0, 0, 0],
  scale = 1,
  color,
  metalness,
  roughness,
  glass = false,
}: PropModelProps) {
  const { gl } = useThree();
  const gltf = useLoader(GLTFLoader, src, (loader) => {
    loader.setKTX2Loader(getKtx2(gl));
    loader.setMeshoptDecoder(MeshoptDecoder);
  });

  const scene = useMemo(() => {
    const root = gltf.scene.clone(true);
    root.traverse((node: Object3D) => {
      const mesh = node as Mesh;
      if (!mesh.isMesh) return;
      if (Array.isArray(mesh.material)) {
        mesh.material = mesh.material.map((material) =>
          tint(material as MeshStandardMaterial, { color, metalness, roughness, glass }),
        );
      } else {
        mesh.material = tint(mesh.material as MeshStandardMaterial, { color, metalness, roughness, glass });
      }
    });
    return root;
  }, [gltf, color, metalness, roughness, glass]);

  useEffect(() => () => disposeMaterials(scene), [scene]);

  return <primitive object={scene} position={position} rotation={rotation} scale={scale} />;
}

export const PROP = {
  rope: "/museum/props/rope.glb",
  trophy: "/museum/props/trophy.glb",
  bench: "/museum/props/bench.glb",
  glassCase: "/museum/props/glass_case.glb",
  glassTall: "/museum/props/glass_tall.glb",
  banner: "/museum/props/banner.glb",
  plant: "/museum/props/plant.glb",
  plant2: "/museum/props/plant2.glb",
  bust: "/museum/props/bust.glb",
  sculpture: "/museum/props/sculpture.glb",
  doorway: "/museum/props/doorway.glb",
  arch: "/museum/props/arch.glb",
} as const;
