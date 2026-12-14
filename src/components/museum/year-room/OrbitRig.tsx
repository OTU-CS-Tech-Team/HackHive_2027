"use client";

import { useEffect, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { MathUtils, Vector3 } from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";

export type DollyRequest = {
  /** World-space point on the painting face. */
  lookAt: [number, number, number];
  /** Preferred camera stand-off in front of the painting. */
  standOff: [number, number, number];
  /** Called once the ~400ms dolly finishes (or immediately if aborted). */
  onComplete: () => void;
};

type OrbitRigProps = {
  enabled: boolean;
  minDistance: number;
  maxDistance: number;
  lookTarget: [number, number, number];
  /** Absolute default camera position matching computeCameraFit. */
  cameraPosition: [number, number, number];
  /** Wider yaw on phones so a closer start can rotate back to the cube. */
  wideYaw?: boolean;
  dolly: DollyRequest | null;
};

const DOLLY_MS = 400;

/** Clamped orbit: limited pitch, no pan. Optional focus dolly. */
export default function OrbitRig({
  enabled,
  minDistance,
  maxDistance,
  lookTarget,
  cameraPosition,
  wideYaw = false,
  dolly,
}: OrbitRigProps) {
  const { camera, gl, invalidate } = useThree();
  const controls = useRef<OrbitControls | null>(null);
  const dollyRef = useRef<{
    startCam: Vector3;
    endCam: Vector3;
    startTarget: Vector3;
    endTarget: Vector3;
    t0: number;
    onComplete: () => void;
  } | null>(null);
  const completedKey = useRef<string | null>(null);

  useEffect(() => {
    // Apply the fitted pose before OrbitControls samples the camera.
    camera.position.set(...cameraPosition);
    camera.lookAt(...lookTarget);

    const orbit = new OrbitControls(camera, gl.domElement);
    orbit.enableDamping = true;
    orbit.dampingFactor = 0.08;
    orbit.enablePan = false;
    orbit.minDistance = minDistance;
    orbit.maxDistance = maxDistance;
    orbit.minPolarAngle = Math.PI / 2 - 0.55;
    orbit.maxPolarAngle = Math.PI / 2 - 0.22;
    // Desktop: ±45° around the isometric diagonal. Phone: full corner quadrant.
    orbit.minAzimuthAngle = wideYaw ? -0.05 : Math.PI / 4 - Math.PI / 4;
    orbit.maxAzimuthAngle = wideYaw ? Math.PI / 2 + 0.05 : Math.PI / 4 + Math.PI / 4;
    orbit.target.set(...lookTarget);
    orbit.enabled = enabled;
    const onChange = () => invalidate();
    orbit.addEventListener("change", onChange);
    orbit.update();
    // Re-assert pose after the first update so damping/spherical state matches the fit.
    camera.position.set(...cameraPosition);
    orbit.target.set(...lookTarget);
    orbit.update();
    controls.current = orbit;
    invalidate();
    return () => {
      orbit.removeEventListener("change", onChange);
      orbit.dispose();
      controls.current = null;
    };
  }, [
    camera,
    gl,
    enabled,
    minDistance,
    maxDistance,
    lookTarget,
    cameraPosition,
    wideYaw,
    invalidate,
  ]);

  useEffect(() => {
    if (controls.current) controls.current.enabled = enabled && !dolly;
  }, [enabled, dolly]);

  useEffect(() => {
    if (!dolly) {
      completedKey.current = null;
      return;
    }
    const key = `${dolly.lookAt.join(",")}|${dolly.standOff.join(",")}`;
    if (completedKey.current === key) return;
    completedKey.current = key;

    const orbit = controls.current;
    const endCam = new Vector3(...dolly.standOff);
    const endTarget = new Vector3(...dolly.lookAt);
    // Keep stand-off within orbit distance clamps relative to target.
    const dist = endCam.distanceTo(endTarget);
    const clamped = MathUtils.clamp(dist, minDistance * 0.85, maxDistance);
    if (dist > 0.001) {
      endCam.copy(endTarget).add(endCam.clone().sub(endTarget).setLength(clamped));
    }

    dollyRef.current = {
      startCam: camera.position.clone(),
      endCam,
      startTarget: orbit ? orbit.target.clone() : new Vector3(...lookTarget),
      endTarget,
      t0: performance.now(),
      onComplete: dolly.onComplete,
    };
    if (orbit) orbit.enabled = false;
    invalidate();
  }, [dolly, camera, minDistance, maxDistance, lookTarget, invalidate]);

  useFrame(() => {
    const anim = dollyRef.current;
    if (anim) {
      const u = Math.min(1, (performance.now() - anim.t0) / DOLLY_MS);
      const e = 1 - Math.pow(1 - u, 3);
      camera.position.lerpVectors(anim.startCam, anim.endCam, e);
      const target = new Vector3().lerpVectors(anim.startTarget, anim.endTarget, e);
      if (controls.current) {
        controls.current.target.copy(target);
        controls.current.update();
      } else {
        camera.lookAt(target);
      }
      invalidate();
      if (u >= 1) {
        const done = anim.onComplete;
        dollyRef.current = null;
        if (controls.current) controls.current.enabled = enabled;
        done();
      }
      return;
    }
    if (controls.current?.enabled) controls.current.update();
  });

  return null;
}
