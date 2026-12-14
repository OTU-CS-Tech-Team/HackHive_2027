import { ROOM_SIZE, WALL_HEIGHT } from "./themes";

export type CameraFit = {
  /** Horizontal offset along +X/+Z from room center. */
  distance: number;
  /** Camera Y above the floor. */
  height: number;
  fov: number;
  /** Orbit zoom clamp (world-space distance from target). */
  minDistance: number;
  maxDistance: number;
};

/**
 * Fit the isometric cube with margin for any viewport aspect.
 * Narrow/tall phones need more distance so left/right edges stay on-screen.
 */
export function computeCameraFit(aspect: number, opts?: { margin?: number }): CameraFit {
  // Tighter margin so hero paintings read large; phones still clear the cube edges.
  const margin = opts?.margin ?? (aspect < 0.85 ? 1.24 : aspect < 1.1 ? 1.14 : 1.04);
  const safeAspect = Math.max(0.45, Math.min(aspect || 1, 2.6));
  // Wider FOV on portrait so distance stays reasonable while clearing side edges.
  const fov = safeAspect < 0.85 ? 48 : safeAspect < 1.1 ? 40 : 38;
  const vFov = (fov * Math.PI) / 180;
  const hFov = 2 * Math.atan(Math.tan(vFov / 2) * safeAspect);

  // Bounding extents of the diorama silhouette from the 45° view.
  // Weight wall height over floor diagonal so a longer gallery doesn't push the camera so far that paintings shrink on screen.
  const halfFloorDiag = ROOM_SIZE * Math.SQRT1_2 * 0.84;
  const verticalExtent = Math.max(WALL_HEIGHT * 0.82, ROOM_SIZE * 0.3);

  const distForHeight = (verticalExtent * margin) / Math.tan(vFov / 2);
  const distForWidth = (halfFloorDiag * margin) / Math.tan(hFov / 2);
  const worldDist = Math.max(distForHeight, distForWidth);

  // Camera sits on the isometric diagonal: offset d on X and Z, height ≈ 0.7d.
  const heightFactor = safeAspect < 0.85 ? 0.78 : 0.7;
  const distance = worldDist / Math.sqrt(2 + heightFactor * heightFactor);
  const height = distance * heightFactor;

  // Zoom must never go closer than a fit that still clears the cube edges on phones.
  const minDistance = worldDist * (safeAspect < 0.85 ? 0.98 : safeAspect < 1.1 ? 0.94 : 0.9);
  const maxDistance = worldDist * (safeAspect < 0.85 ? 1.65 : 1.8);

  return { distance, height, fov, minDistance, maxDistance };
}

/** World-space distance from camera position to look target. */
export function cameraWorldDistance(
  distance: number,
  height: number,
  targetY = 1.85,
): number {
  const dy = height - targetY;
  return Math.sqrt(distance * distance * 2 + dy * dy);
}
