"use client";

import { useEffect, useState, type RefObject } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import type { PerspectiveCamera } from "three";
import type { Show } from "../show";
import { createWorld, type Anchors, type LetterBox } from "./world";

type StageProps = {
  show: RefObject<Show>;
  /** Where the present and paper are on screen, every frame until the letter is out. */
  onAnchors: (at: Anchors) => void;
  letterBox: RefObject<LetterBox>;
  /** True for accepted hackers once the letter is out. */
  fireworks: boolean;
  /** The name to write under CONGRATS. */
  name: string | null;
  low: boolean;
  onReady: () => void;
};

function Stage({ show, onAnchors, letterBox, fireworks, name, low, onReady }: StageProps) {
  const [world] = useState(() => createWorld(low));
  const { size, viewport, camera, gl } = useThree();
  const { width, height } = size;
  const { dpr } = viewport;

  useEffect(() => () => world.dispose(), [world]);

  useEffect(() => world.resize({ width, height, dpr }), [world, width, height, dpr]);

  useEffect(() => {
    if (!fireworks) return;
    let live = true;
    const family = `${getComputedStyle(document.documentElement).getPropertyValue("--font-grotesk") || "system-ui"}, system-ui, sans-serif`;
    const write = () => {
      if (live) world.write(name, family, Math.min(24, height * 0.03), letterBox.current.top - 8);
    };
    // Written straight away, and again if the bold face wasn't in yet.
    write();
    const face = `800 100px ${family}`;
    if (!document.fonts.check(face)) document.fonts.load(face).then(write, () => {});
    return () => {
      live = false;
    };
  }, [world, fireworks, name, width, height, dpr, letterBox]);

  useFrame(({ clock, camera }) => {
    const at = world.draw(show.current, clock.elapsedTime, camera as PerspectiveCamera, letterBox.current.aspect);
    if (at) onAnchors(at);
  });

  useEffect(() => {
    // Shaders built now rather than on the frame each thing first appears.
    gl.compile(world.root, camera);
    const id = requestAnimationFrame(() => requestAnimationFrame(onReady));
    return () => cancelAnimationFrame(id);
  }, [world, gl, camera, onReady]);

  return <primitive object={world.root} dispose={null} />;
}

export function Scene({ onLost, ...props }: StageProps & { onLost: () => void }) {
  return (
    <Canvas
      flat
      dpr={[1, props.low ? 1.5 : 1.75]}
      camera={{ fov: 35, near: 0.5, far: 90, position: [0, 2.5, 9] }}
      gl={{ antialias: true, powerPreference: "high-performance" }}
      onCreated={({ gl }) => gl.domElement.addEventListener("webglcontextlost", onLost, { once: true })}
      aria-hidden
    >
      <Stage {...props} />
    </Canvas>
  );
}
