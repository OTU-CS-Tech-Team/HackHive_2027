"use client";

import { useEffect, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { ROOM_CENTER } from "./themes";

type OrbitRigProps = {
  enabled: boolean;
  /** Pull camera farther on phones so the whole cube fits. */
  compact: boolean;
};

/** Clamped orbit: about 90° of yaw, limited pitch, no pan; zoom without flipping into walls. */
export default function OrbitRig({ enabled, compact }: OrbitRigProps) {
  const { camera, gl } = useThree();
  const controls = useRef<OrbitControls | null>(null);

  useEffect(() => {
    const orbit = new OrbitControls(camera, gl.domElement);
    orbit.enableDamping = true;
    orbit.dampingFactor = 0.08;
    orbit.enablePan = false;
    // Keep maxDistance above the initial camera distance so OrbitControls
    // does not yank the view back into a wall-bleeding close-up.
    orbit.minDistance = compact ? 18 : 16;
    orbit.maxDistance = compact ? 36 : 34;
    orbit.minPolarAngle = Math.PI / 2 - 0.58;
    orbit.maxPolarAngle = Math.PI / 2 - 0.2;
    orbit.minAzimuthAngle = Math.PI / 4 - 0.5;
    orbit.maxAzimuthAngle = Math.PI / 4 + 0.5;
    orbit.target.set(...ROOM_CENTER);
    orbit.enabled = enabled;
    orbit.update();
    controls.current = orbit;
    return () => {
      orbit.dispose();
      controls.current = null;
    };
  }, [camera, gl, enabled, compact]);

  useEffect(() => {
    if (controls.current) controls.current.enabled = enabled;
  }, [enabled]);

  useFrame(() => {
    controls.current?.update();
  });

  return null;
}
