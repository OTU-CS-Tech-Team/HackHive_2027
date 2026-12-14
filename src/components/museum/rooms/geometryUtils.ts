import {
  BufferGeometry,
  Euler,
  Matrix4,
  Quaternion,
  Vector3,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

export type Vec3Tuple = [number, number, number];

export type StaticGeoPart = {
  geometry: BufferGeometry;
  matrix?: Matrix4;
};

/** Compose a TRS Matrix4 matching Three.js Object3D default XYZ Euler order. */
export function composeMatrix(
  position: Vec3Tuple = [0, 0, 0],
  rotation: Vec3Tuple = [0, 0, 0],
  scale: number | Vec3Tuple = 1,
): Matrix4 {
  const pos = new Vector3(position[0], position[1], position[2]);
  const quat = new Quaternion().setFromEuler(new Euler(rotation[0], rotation[1], rotation[2], "XYZ"));
  const scl = typeof scale === "number" ? new Vector3(scale, scale, scale) : new Vector3(scale[0], scale[1], scale[2]);
  return new Matrix4().compose(pos, quat, scl);
}

/**
 * Merge static BufferGeometries into a single draw call.
 * Converts geometries to a common attribute layout, bakes each part's transform,
 * and disposes all temporary geometries so nothing leaks.
 */
export function mergeStaticGeometries(parts: StaticGeoPart[]): BufferGeometry {
  if (parts.length === 0) return new BufferGeometry();

  const prepared: BufferGeometry[] = [];
  let commonAttrs: Set<string> | null = null;

  for (const part of parts) {
    const raw = part.geometry;
    const g = raw.index ? raw.toNonIndexed() : raw.clone();
    if (part.matrix) g.applyMatrix4(part.matrix);
    const names = new Set(Object.keys(g.attributes));
    if (commonAttrs === null) {
      commonAttrs = names;
    } else {
      for (const attr of [...commonAttrs]) {
        if (!names.has(attr)) commonAttrs.delete(attr);
      }
    }
    prepared.push(g);
  }

  for (const g of prepared) {
    for (const attr of Object.keys(g.attributes)) {
      if (commonAttrs && !commonAttrs.has(attr)) g.deleteAttribute(attr);
    }
  }

  const merged = mergeGeometries(prepared, false);
  for (const g of prepared) g.dispose();
  if (!merged) {
    throw new Error("mergeStaticGeometries: failed to merge geometries");
  }
  return merged;
}
