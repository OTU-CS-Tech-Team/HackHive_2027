"use client";

import { useEffect } from "react";
import { PrizeWallBackground } from "@/lib/prize-wall-background";

// Full-page arcade prize wall. Like the PCB background, PrizeWallBackground adds its own
// fixed canvas to <body> (z-index -1, behind all content, clicks pass through), so this
// component renders nothing itself.
export function PrizeWallBackdrop() {
  useEffect(() => {
    const bg = new PrizeWallBackground(document.body, {
      dim: 0.15, // 0..1 dark overlay (default 0.2). Lower = brighter wall.
    });
    return () => bg.destroy(); // removes the canvas when you leave the tab
  }, []);
  return null;
}
