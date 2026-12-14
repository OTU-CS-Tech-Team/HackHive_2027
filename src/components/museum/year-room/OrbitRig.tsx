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
  const poseKeyRef = useRef<string>("");
  const appliedKeyRef = useRef<string | null>(null);
  const posePosRef = useRef(cameraPosition);
  const poseTargetRef = useRef(lookTarget);
  const poseMinRef = useRef(minDistance);
  const poseMaxRef = useRef(maxDistance);
  const poseWideRef = useRef(wideYaw);

  useEffect(() => {
    const key = [
      cameraPosition.join(","),
      lookTarget.join(","),
      minDistance,
      maxDistance,
      wideYaw ? 1 : 0,
    ].join("|");
    poseKeyRef.current = key;
    posePosRef.current = cameraPosition;
    poseTargetRef.current = lookTarget;
    poseMinRef.current = minDistance;
    poseMaxRef.current = maxDistance;
    poseWideRef.current = wideYaw;
    invalidate();
  }, [cameraPosition, lookTarget, minDistance, maxDistance, wideYaw, invalidate]);

  useEffect(() => {
    const orbit = new OrbitControls(camera, gl.domElement);
    orbit.enableDamping = true;
    orbit.dampingFactor = 0.08;
    orbit.enablePan = false;
    orbit.minPolarAngle = Math.PI / 2 - 0.55;
    orbit.maxPolarAngle = Math.PI / 2 - 0.22;
    orbit.enabled = enabled;
    const onChange = () => invalidate();
    orbit.addEventListener("change", onChange);
    controls.current = orbit;
    appliedKeyRef.current = null;
    invalidate();
    return () => {
      orbit.removeEventListener("change", onChange);
      orbit.dispose();
      controls.current = null;
    };
  }, [camera, gl, enabled, invalidate]);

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
    const orbit = controls.current;
    const key = poseKeyRef.current;

    // Apply fitted pose in the render loop via Vector3 methods (same pattern as meadow World).
    if (key && appliedKeyRef.current !== key) {
      const pos = posePosRef.current;
      const target = poseTargetRef.current;
      camera.position.set(pos[0], pos[1], pos[2]);
      camera.lookAt(target[0], target[1], target[2]);
      if (orbit) {
        orbit.minDistance = poseMinRef.current;
        orbit.maxDistance = poseMaxRef.current;
        orbit.minAzimuthAngle = poseWideRef.current ? -0.05 : Math.PI / 4 - Math.PI / 4;
        orbit.maxAzimuthAngle = poseWideRef.current ? Math.PI / 2 + 0.05 : Math.PI / 4 + Math.PI / 4;
        orbit.target.set(target[0], target[1], target[2]);
        orbit.update();
        camera.position.set(pos[0], pos[1], pos[2]);
        orbit.target.set(target[0], target[1], target[2]);
        orbit.update();
      }
      appliedKeyRef.current = key;
      invalidate();
    }

    const anim = dollyRef.current;
    if (anim) {
      const u = Math.min(1, (performance.now() - anim.t0) / DOLLY_MS);
      const e = 1 - Math.pow(1 - u, 3);
      camera.position.lerpVectors(anim.startCam, anim.endCam, e);
      const target = new Vector3().lerpVectors(anim.startTarget, anim.endTarget, e);
      if (orbit) {
        orbit.target.copy(target);
        orbit.update();
      } else {
        camera.lookAt(target);
      }
      invalidate();
      if (u >= 1) {
        const done = anim.onComplete;
        dollyRef.current = null;
        if (orbit) orbit.enabled = enabled;
        done();
      }
      return;
    }
    if (orbit?.enabled) orbit.update();
  });

  return null;
}
