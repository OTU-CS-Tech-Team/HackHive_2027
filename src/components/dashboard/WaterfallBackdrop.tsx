"use client";

import { useEffect, useRef, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { WaterfallScene, type Region } from "@/lib/waterfall-scene";

// One valley, three slices. Pick the slice with the `region` prop:
//   schedule -> "top", application -> "middle", looking for group -> "bottom".
// Rendered only by WaterfallHost, so it stays mounted while you move between pages.
const subscribeNoop = (): (() => void) => () => {};

export function WaterfallBackdrop({ region, active = true }: { region: Region; active?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const sceneRef = useRef<WaterfallScene | null>(null);
  const initialRegion = useRef(region);
  const wasActive = useRef(false);

  // false on the server, true in the browser (document.body only exists there)
  const mounted = useSyncExternalStore(subscribeNoop, () => true, () => false);

  // 1. Create the scene. This effect must come before the one that drives it.
  useEffect(() => {
    const canvas = ref.current;
    if (!mounted || !canvas) return;
    const scene = new WaterfallScene(canvas, 7, initialRegion.current);
    scene.preload();
    sceneRef.current = scene;
    return () => {
      scene.stop();
      sceneRef.current = null;
      wasActive.current = false;
    };
  }, [mounted]);

  // 2. Drive it: glide if it was already visible, otherwise jump.
  useEffect(() => {
    const canvas = ref.current;
    const scene = sceneRef.current;
    if (!mounted || !canvas || !scene) return;
    scene.setRegion(region, wasActive.current && active);
    wasActive.current = active;
    canvas.style.visibility = active ? "visible" : "hidden";
    if (active) scene.start();
    else scene.stop();
  }, [active, mounted, region]);

  if (!mounted) return null;

  // Portal into <body> so no layout wrapper can clip or resize the fixed canvas.
  // zIndex -1 keeps it behind all page content.
  return createPortal(
    <canvas
      ref={ref}
      data-waterfall-backdrop=""
      data-dashboard-background={`waterfall-${region}`}
      aria-hidden
      style={{
        position: "fixed",
        inset: 0,
        width: "100%",
        height: "100%",
        zIndex: -1,
        pointerEvents: "none",
        visibility: active ? "visible" : "hidden",
      }}
    />,
    document.body,
  );
}