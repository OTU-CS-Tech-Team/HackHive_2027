"use client";

import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useRef } from "react";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";

type Props = {
  enabled: boolean;
  /** Look-at point inside the room. */
  target?: [number, number, number];
  minDistance?: number;
  maxDistance?: number;
};

/**
 * Orbit + zoom for the year view only.
 * Azimuth clamped to ~90° total (±45°); polar and distance kept in a comfortable range.
 */
export function ClampedOrbit({
  enabled,
  target = [0, 1.15, 0],
  minDistance = 4.2,
  maxDistance = 11,
}: Props) {
  const { camera, gl } = useThree();
  const controls = useRef<OrbitControls | null>(null);

  const [tx, ty, tz] = target;

  useEffect(() => {
    const next = new OrbitControls(camera, gl.domElement);
    next.enableDamping = true;
    next.dampingFactor = 0.08;
    next.enablePan = false;
    next.minDistance = minDistance;
    next.maxDistance = maxDistance;
    // ~90° yaw window
    next.minAzimuthAngle = -Math.PI / 4;
    next.maxAzimuthAngle = Math.PI / 4;
    next.minPolarAngle = Math.PI / 5;
    next.maxPolarAngle = Math.PI / 2.05;
    next.target.set(tx, ty, tz);
    next.update();
    controls.current = next;
    return () => {
      next.dispose();
      controls.current = null;
    };
  }, [camera, gl, minDistance, maxDistance, tx, ty, tz]);

  useEffect(() => {
    const current = controls.current;
    if (!current) return;
    current.enabled = enabled;
  }, [enabled]);

  useFrame(() => {
    controls.current?.update();
  });

  return null;
}
