"use client";

import { useEffect, useRef, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { PolonskyPirateMapScene } from "@/lib/polonsky-pirate-map-scene";

// Full-page pirate-map scene. Rendered through a portal straight into <body> so no layout
// wrapper can clip or cover it (same approach as WaterfallBackdrop). 7, 8 best so far
const subscribeNoop = (): (() => void) => () => {};

export function PolonskyMapBackdrop({ seed = 0, easterEggs = 30 }: { seed?: number; easterEggs?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);

  // false while rendering on the server, true in the browser. (document.body, the portal target,
  // only exists there.) useSyncExternalStore avoids calling setState inside an effect.
  const mounted = useSyncExternalStore(subscribeNoop, () => true, () => false);

  useEffect(() => {
    const canvas = ref.current;
    if (!mounted || !canvas) return;
    const scene = new PolonskyPirateMapScene(canvas, seed, easterEggs);
    scene.start();
    return () => scene.stop();
  }, [mounted, seed, easterEggs]);

  if (!mounted) return null;

  // zIndex -1 keeps it behind all page content; clicks pass straight through.
  return createPortal(
    <canvas
      ref={ref}
      data-polonsky-backdrop=""
      aria-hidden
      style={{ position: "fixed", inset: 0, width: "100%", height: "100%", zIndex: -1, pointerEvents: "none" }}
    />,
    document.body,
  );
}