import {
  BackSide,
  BufferAttribute,
  Color,
  DataTexture,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshToonMaterial,
  NearestFilter,
  RedFormat,
  Vector3,
  Quaternion,
  type BufferGeometry,
  type Material,
  type Object3D,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

// The avatar bee's look (Bee3D.tsx): flat steps of light and an ink outline.
// Each prop is merged into a single vertex-coloured mesh plus its outline, so
// the whole scene stays at a few dozen draw calls on a phone.

export const TAU = Math.PI * 2;
export const HONEY = "#f5b83d";
export const HONEY_LIGHT = "#ffd062";
export const INK = "#0d2230";
export const SKY = "#62c0f5";
export const CREAM = "#fff6e2";

export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
export const smooth = (a: number, b: number, x: number) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

/** A small seeded generator, so the scene is dressed the same way every time. */
export function seeded(seed: number) {
  let s = seed;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export type Kit = { toon: MeshToonMaterial; ink: MeshBasicMaterial };

export function createKit(): Kit {
  const steps = new DataTexture(new Uint8Array([105, 185, 255]), 3, 1, RedFormat);
  steps.minFilter = steps.magFilter = NearestFilter;
  steps.needsUpdate = true;
  const ink = new MeshBasicMaterial({ color: "#071420", side: BackSide });
  ink.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace("#include <begin_vertex>", "vec3 transformed = position + normal * 0.02;");
  };
  return { toon: new MeshToonMaterial({ vertexColors: true, gradientMap: steps }), ink };
}

export function paint(geometry: BufferGeometry, color: string) {
  const geo = geometry.index ? geometry.toNonIndexed() : geometry;
  if (geo !== geometry) geometry.dispose();
  for (const name of Object.keys(geo.attributes)) if (name !== "position" && name !== "normal") geo.deleteAttribute(name);
  const { r, g, b } = new Color(color);
  const count = geo.attributes.position.count;
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) colors.set([r, g, b], i * 3);
  geo.setAttribute("color", new BufferAttribute(colors, 3));
  return geo;
}

/** Painted pieces, merged into one mesh with its ink line. */
export function prop(kit: Kit, pieces: BufferGeometry[]) {
  const geo = mergeGeometries(pieces)!;
  pieces.forEach((piece) => piece.dispose());
  const group = new Group();
  group.add(new Mesh(geo, kit.toon), new Mesh(geo, kit.ink));
  return group;
}

const UP = new Vector3(0, 1, 0);
/** Stands a Y-up shape on the line from a to b. */
export function along(geo: BufferGeometry, a: Vector3, b: Vector3) {
  geo.applyQuaternion(new Quaternion().setFromUnitVectors(UP, b.clone().sub(a).normalize()));
  const mid = a.clone().add(b).multiplyScalar(0.5);
  return geo.translate(mid.x, mid.y, mid.z);
}

export function disposeAll(root: Object3D) {
  root.traverse((object) => {
    const { geometry, material } = object as Partial<Mesh>;
    geometry?.dispose();
    for (const m of ([] as Material[]).concat(material ?? [])) {
      for (const value of Object.values(m)) if (value?.isTexture) value.dispose();
      m.dispose();
    }
  });
}
