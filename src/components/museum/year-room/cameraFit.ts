import { Matrix4, PerspectiveCamera, Vector3, Vector4 } from "three";
import { ROOM_CENTER, ROOM_SIZE, WALL_HEIGHT } from "./themes";

export type CameraFit = {
  /** Horizontal offset along +X/+Z from the look target. */
  distance: number;
  /** Camera Y above the floor. */
  height: number;
  fov: number;
  /** Orbit zoom clamp (world-space distance from target). */
  minDistance: number;
  maxDistance: number;
  /** World-space look-at used for this framing. */
  target: [number, number, number];
  /** Absolute camera position for the default view. */
  position: [number, number, number];
};

export type ViewportSize = { width: number; height: number };

/** Eight corners of the museum cube (floor + ceiling). */
export function roomBoundingCorners(
  size = ROOM_SIZE,
  wallHeight = WALL_HEIGHT,
): Array<[number, number, number]> {
  const corners: Array<[number, number, number]> = [];
  for (const x of [0, size]) {
    for (const y of [0, wallHeight]) {
      for (const z of [0, size]) {
        corners.push([x, y, z]);
      }
    }
  }
  return corners;
}

function buildViewProjection(
  position: [number, number, number],
  target: [number, number, number],
  fov: number,
  aspect: number,
): Matrix4 {
  const camera = new PerspectiveCamera(fov, aspect, 0.1, 200);
  camera.position.set(...position);
  camera.lookAt(...target);
  camera.updateMatrixWorld(true);
  camera.updateProjectionMatrix();
  return new Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
}

/** Project a world point to NDC (x,y in [-1,1] when inside the frustum). */
export function projectWorldToNdc(
  point: [number, number, number],
  viewProjection: Matrix4,
): { x: number; y: number; w: number } {
  const v = new Vector4(point[0], point[1], point[2], 1).applyMatrix4(viewProjection);
  if (Math.abs(v.w) < 1e-8) return { x: 0, y: 0, w: v.w };
  return { x: v.x / v.w, y: v.y / v.w, w: v.w };
}

/**
 * True when every room corner projects inside the viewport with NDC padding.
 * `marginNdc` is the inset from each edge (0.08 ≈ 8% padding).
 */
export function roomCornersFitViewport(
  fit: Pick<CameraFit, "position" | "target" | "fov">,
  aspect: number,
  marginNdc = 0.12,
): boolean {
  const safeAspect = Math.max(0.45, Math.min(aspect || 1, 2.6));
  const viewProjection = buildViewProjection(fit.position, fit.target, fit.fov, safeAspect);
  const limit = 1 - marginNdc;
  for (const corner of roomBoundingCorners()) {
    const ndc = projectWorldToNdc(corner, viewProjection);
    if (ndc.w <= 0) return false;
    if (Math.abs(ndc.x) > limit || Math.abs(ndc.y) > limit) return false;
  }
  return true;
}

function fovForAspect(aspect: number) {
  if (aspect < 0.85) return 46;
  if (aspect < 1.1) return 40;
  return 36;
}

function heightFactorForAspect(aspect: number) {
  return aspect < 0.85 ? 0.78 : 0.7;
}

function isometricPose(
  worldDist: number,
  heightFactor: number,
  target: [number, number, number],
): { distance: number; height: number; position: [number, number, number] } {
  const distance = worldDist / Math.sqrt(2 + heightFactor * heightFactor);
  const height = distance * heightFactor;
  return {
    distance,
    height,
    position: [target[0] + distance, height, target[2] + distance],
  };
}

/**
 * Fit the whole museum cube using its projected bounding-box corners.
 * Binary-searches distance along the isometric diagonal until all 8 corners
 * sit inside the viewport with comfortable padding.
 */
export function computeCameraFit(
  aspect: number,
  opts?: { marginNdc?: number; target?: [number, number, number] },
): CameraFit {
  const safeAspect = Math.max(0.45, Math.min(aspect || 1, 2.6));
  const fov = fovForAspect(safeAspect);
  const heightFactor = heightFactorForAspect(safeAspect);
  // ~12% NDC inset so wall ends and the front corner keep comfortable padding.
  const marginNdc = opts?.marginNdc ?? 0.12;
  const target = opts?.target ?? ([...ROOM_CENTER] as [number, number, number]);

  let lo = 4;
  let hi = 120;
  for (let i = 0; i < 48; i++) {
    const mid = (lo + hi) / 2;
    const pose = isometricPose(mid, heightFactor, target);
    const candidate = { position: pose.position, target, fov };
    if (roomCornersFitViewport(candidate, safeAspect, marginNdc)) hi = mid;
    else lo = mid;
  }

  // Small extra pad so orbit damping / subpixel rounding never clips an edge.
  const worldDist = hi * 1.03;
  const pose = isometricPose(worldDist, heightFactor, target);

  return {
    distance: pose.distance,
    height: pose.height,
    fov,
    target,
    position: pose.position,
    // Allow a little zoom-in without immediately clipping; zoom-out for context.
    minDistance: worldDist * (safeAspect < 0.85 ? 0.92 : 0.88),
    maxDistance: worldDist * (safeAspect < 0.85 ? 1.55 : 1.7),
  };
}

/**
 * Phone default: frame the left gallery wall so several paintings fill the
 * width (readable plaques), while orbit maxDistance still reaches the cube.
 */
export function computePhoneWallFocus(aspect: number): CameraFit {
  const safeAspect = Math.max(0.45, Math.min(aspect || 1, 2.6));
  const full = computeCameraFit(safeAspect, { marginNdc: 0.12 });
  const fov = fovForAspect(safeAspect);

  // Look at mid left-wall gallery — paintings face +X into the room.
  const target: [number, number, number] = [0.2, 2.15, ROOM_SIZE * 0.5];
  // Stand far enough to see ~3 paintings across on a portrait phone.
  const standOff = Math.min(ROOM_SIZE * 0.55, 5.6);
  const camY = 2.55;
  const position: [number, number, number] = [standOff, camY, ROOM_SIZE * 0.52];
  const dx = position[0] - target[0];
  const dy = position[1] - target[1];
  const dz = position[2] - target[2];
  const wallDist = Math.sqrt(dx * dx + dy * dy + dz * dz);

  return {
    distance: Math.abs(dx),
    height: camY,
    fov,
    target,
    position,
    minDistance: Math.max(2.4, wallDist * 0.7),
    maxDistance: full.maxDistance,
  };
}

/** Pick full-cube framing on wide viewports; wall focus on phones. */
export function computeViewportCameraFit(aspect: number): CameraFit {
  const safeAspect = Math.max(0.45, Math.min(aspect || 1, 2.6));
  if (safeAspect < 0.85) return computePhoneWallFocus(safeAspect);
  return computeCameraFit(safeAspect);
}

export function fitForViewportSize(size: ViewportSize): CameraFit {
  return computeViewportCameraFit(size.width / Math.max(1, size.height));
}
