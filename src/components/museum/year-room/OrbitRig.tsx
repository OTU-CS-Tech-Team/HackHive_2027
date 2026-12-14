"use client";

import { useEffect, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { ROOM_CENTER } from "./themes";

type OrbitRigProps = {
  enabled: boolean;
  minDistance: number;
  maxDistance: number;
};

/** Clamped orbit: ±45° yaw (~90° total), limited pitch, no pan. */
export default function OrbitRig({ enabled, minDistance, maxDistance }: OrbitRigProps) {
  const { camera, gl, invalidate } = useThree();
  const controls = useRef<OrbitControls | null>(null);

  useEffect(() => {
    const orbit = new OrbitControls(camera, gl.domElement);
    orbit.enableDamping = true;
    orbit.dampingFactor = 0.08;
    orbit.enablePan = false;
    orbit.minDistance = minDistance;
    orbit.maxDistance = maxDistance;
    orbit.minPolarAngle = Math.PI / 2 - 0.55;
    orbit.maxPolarAngle = Math.PI / 2 - 0.22;
    // ±45° around the isometric diagonal (π/4).
    orbit.minAzimuthAngle = Math.PI / 4 - Math.PI / 4;
    orbit.maxAzimuthAngle = Math.PI / 4 + Math.PI / 4;
    orbit.target.set(...ROOM_CENTER);
    orbit.enabled = enabled;
    const onChange = () => invalidate();
    orbit.addEventListener("change", onChange);
    orbit.update();
    controls.current = orbit;
    invalidate();
    return () => {
      orbit.removeEventListener("change", onChange);
      orbit.dispose();
      controls.current = null;
    };
  }, [camera, gl, enabled, minDistance, maxDistance, invalidate]);

  useEffect(() => {
    if (controls.current) controls.current.enabled = enabled;
  }, [enabled]);

  useFrame(() => {
    if (controls.current?.enabled) controls.current.update();
  });

  return null;
}
