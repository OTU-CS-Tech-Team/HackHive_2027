"use client";

import { useEffect, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { ROOM_SIZE } from "./themes";

type OrbitRigProps = {
  enabled: boolean;
};

/** Clamped orbit: about 90° of yaw, limited pitch, no pan; zoom without flipping into walls. */
export default function OrbitRig({ enabled }: OrbitRigProps) {
  const { camera, gl } = useThree();
  const controls = useRef<OrbitControls | null>(null);

  useEffect(() => {
    const orbit = new OrbitControls(camera, gl.domElement);
    orbit.enableDamping = true;
    orbit.dampingFactor = 0.08;
    orbit.enablePan = false;
    orbit.minDistance = 7.2;
    orbit.maxDistance = 14.5;
    orbit.minPolarAngle = Math.PI / 2 - 0.55;
    orbit.maxPolarAngle = Math.PI / 2 - 0.08;
    orbit.minAzimuthAngle = Math.PI / 4 - 0.7;
    orbit.maxAzimuthAngle = Math.PI / 4 + 0.7;
    orbit.target.set(ROOM_SIZE * 0.42, 1.55, ROOM_SIZE * 0.42);
    orbit.enabled = enabled;
    orbit.update();
    controls.current = orbit;
    return () => {
      orbit.dispose();
      controls.current = null;
    };
  }, [camera, gl, enabled]);

  useEffect(() => {
    if (controls.current) controls.current.enabled = enabled;
  }, [enabled]);

  useFrame(() => {
    controls.current?.update();
  });

  return null;
}
