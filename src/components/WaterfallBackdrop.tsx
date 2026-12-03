"use client";

import { useEffect, useRef, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { WaterfallScene, type Region } from "@/lib/waterfall-scene";

// One valley, three slices. Pick the slice with the `region` prop:
//   schedule -> "top", application -> "middle", looking for group -> "bottom".
// (Don't export plain constants from this file: it's a client module, and a server
// component like page.tsx can't read non-component exports from one.)
const subscribeNoop = (): (() => void) => () => {};

export function WaterfallBackdrop({ region, active = true }: { region: Region; active?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const sceneRef = useRef<WaterfallScene | null>(null);
  const initialRegion = useRef(region);

  // false while rendering on the server, true in the browser. (document.body, the portal target,
  // only exists there.) useSyncExternalStore avoids calling setState inside an effect.
  const mounted = useSyncExternalStore(subscribeNoop, () => true, () => false);

  useEffect(() => {
    const canvas = ref.current;
    if (!mounted || !canvas) return;
    const scene = new WaterfallScene(canvas, 7, initialRegion.current);
    scene.preload();
    sceneRef.current = scene;
    return () => {
      scene.stop();
      sceneRef.current = null;
    };
  }, [mounted]);

  useEffect(() => {
    const canvas = ref.current;
    const scene = sceneRef.current;
    if (!mounted || !canvas || !scene) return;
    scene.setRegion(region);
    canvas.style.visibility = active ? "visible" : "hidden";
    if (active) scene.start();
    else scene.stop();
  }, [active, mounted, region]);

  if (!mounted) return null;

  // zIndex -1 keeps it behind ALL page content (sidebar included). With z-index 0 it would paint
  // over any element that isn't positioned itself. Safe here because the portal puts it directly
  // under <body>, so no layout wrapper's background can sit between it and the page.
  // Rendered straight into <body> via a portal. Inside the site's layout wrappers a
  // `position: fixed` canvas can be sized or clipped by an ancestor (transform, filter,
  // overflow, a stacking context...). Out here it always covers the real viewport.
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