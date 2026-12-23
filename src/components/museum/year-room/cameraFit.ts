import { Matrix4, PerspectiveCamera, Vector4 } from "three";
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

/** Match the page's narrow breakpoint — phones only, not portrait tablets. */
export const PHONE_MAX_WIDTH_PX = 720;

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
  // Slightly higher camera so taller walls read in the isometric view.
  return aspect < 0.85 ? 0.84 : 0.76;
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

/** World-space distance from camera position to look target. */
export function cameraTargetDistance(
  position: [number, number, number],
  target: [number, number, number],
): number {
  return Math.hypot(position[0] - target[0], position[1] - target[1], position[2] - target[2]);
}

/**
 * Clamp an orbit radius into [minDistance, maxDistance].
 * Non-finite or near-zero distances fall back to `fallback` (usually the fit radius).
 */
export function clampOrbitDistance(
  distance: number,
  minDistance: number,
  maxDistance: number,
  fallback: number,
): number {
  const lo = Math.min(minDistance, maxDistance);
  const hi = Math.max(minDistance, maxDistance);
  if (Number.isNaN(distance) || distance < 1e-4) {
    return Math.min(hi, Math.max(lo, fallback));
  }
  if (!Number.isFinite(distance)) return hi;
  return Math.min(hi, Math.max(lo, distance));
}

/**
 * Cap a wheel/trackpad delta so OrbitControls' 0.95^(delta/100) scale never
 * underflows toward 0 (which can blow `_scale` to Infinity on dolly-out).
 */
export function capZoomDeltaY(deltaY: number, maxAbs = 160): number {
  if (!Number.isFinite(deltaY) || deltaY === 0) return 0;
  const mag = Math.min(Math.abs(deltaY), maxAbs);
  return deltaY < 0 ? -mag : mag;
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
  // ~9% NDC inset — tight enough that taller walls fill the frame without looking tiny.
  const marginNdc = opts?.marginNdc ?? 0.09;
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
    // Default pose is the closest allowed framing — zooming in would clip corners.
    minDistance: worldDist,
    maxDistance: worldDist * (safeAspect < 0.85 ? 1.55 : 1.7),
  };
}

/**
 * Phone default: closer isometric framing so paintings stay readable.
 * Portrait hFOV is too narrow for a head-on wall; instead start ~55% of the
 * full-cube distance with a wider FOV. Users can zoom out to the whole room.
 */
export function computePhoneWallFocus(aspect: number): CameraFit {
  const safeAspect = Math.max(0.45, Math.min(aspect || 1, 2.6));
  const full = computeCameraFit(safeAspect, { marginNdc: 0.12 });
  const heightFactor = heightFactorForAspect(safeAspect);
  const fov = 54;
  const fullWorld = cameraTargetDistance(full.position, full.target);
  const worldDist = fullWorld * 0.55;
  const pose = isometricPose(worldDist, heightFactor, full.target);
  // Cap zoom-out at the full-cube framing distance (not the padded max) so a
  // single huge wheel tick cannot park the camera past a stable exterior view.
  const maxDistance = fullWorld * 1.08;

  return {
    distance: pose.distance,
    height: pose.height,
    fov,
    target: full.target,
    position: pose.position,
    minDistance: worldDist * 0.85,
    maxDistance: Math.max(maxDistance, worldDist * 1.05),
  };
}

/** True when the live canvas should use the closer phone framing. */
export function isPhoneViewportWidth(width: number): boolean {
  return width <= PHONE_MAX_WIDTH_PX;
}

/**
 * Pick the framing the page actually uses for a canvas size.
 * Phones (width ≤ 720) get the closer wall focus; tablets/desktops get the full cube.
 */
export function fitForViewportSize(size: ViewportSize): CameraFit {
  const width = Math.max(1, size.width);
  const height = Math.max(1, size.height);
  const aspect = width / height;
  if (isPhoneViewportWidth(width)) return computePhoneWallFocus(aspect);
  return computeCameraFit(aspect);
}
