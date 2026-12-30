import { BufferGeometry, Float32BufferAttribute, Vector3 } from "three";
import { ROOM_WORLD } from "./roomThemes";
import {
  HEX_ROOM_SIZE,
  isoCubeHexCornerTuples,
  projectIsoXYZ,
  yearAtWorldXYZ,
  type HexPoint,
} from "./roomHexMath";

export {
  HEX_ROOM_SIZE,
  computeRoomHexPercents,
  hexClipPath,
  pointInHexPercent,
  yearAtStillPercent,
  type HexPoint,
} from "./roomHexMath";

export function isoCubeHexCorners(size = HEX_ROOM_SIZE): Vector3[] {
  return isoCubeHexCornerTuples(size).map(([x, y, z]) => new Vector3(x, y, z));
}

export function projectIso(p: Vector3): HexPoint {
  return projectIsoXYZ(p.x, p.y, p.z);
}

/**
 * Local-space hit mesh: cube silhouette projected onto the iso view plane.
 * Pointer handlers should call `yearAtWorldPoint` so shared-seam overlaps
 * resolve to the correct room (matches still Voronoi seams).
 */
export function createIsoCubeHexGeometry(size = HEX_ROOM_SIZE): BufferGeometry {
  const corners = isoCubeHexCorners(size);
  const normal = new Vector3(1, 1, 1).normalize();
  const center = new Vector3(0, size / 2, 0);
  const projected = corners.map((v) => {
    const d = v.clone().sub(center).dot(normal);
    return v.clone().sub(normal.clone().multiplyScalar(d));
  });
  const positions: number[] = [];
  for (let i = 0; i < 6; i += 1) {
    const a = projected[i];
    const b = projected[(i + 1) % 6];
    positions.push(center.x, center.y, center.z, a.x, a.y, a.z, b.x, b.y, b.z);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.computeVertexNormals();
  return geometry;
}

export function yearAtWorldPoint(point: Vector3): ReturnType<typeof yearAtWorldXYZ> {
  return yearAtWorldXYZ(point.x, point.y, point.z, ROOM_WORLD);
}
