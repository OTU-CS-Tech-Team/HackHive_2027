"use client";

import { useEffect, useRef } from "react";
import { PrizeWallBackground } from "@/lib/prize-wall-background";

// Full-page arcade prize wall. Like the PCB background, PrizeWallBackground adds its own
// fixed canvas to <body> (z-index -1, behind all content, clicks pass through), so this
// component renders nothing itself.
export function PrizeWallBackdrop({ active = true }: { active?: boolean }) {
  const background = useRef<PrizeWallBackground | null>(null);
  const activeRef = useRef(active);

  useEffect(() => {
    activeRef.current = active;
  }, [active]);

  useEffect(() => {
    const bg = new PrizeWallBackground(document.body, {
      dim: 0.15, // 0..1 dark overlay (default 0.2). Lower = brighter wall.
      offsetX: (w) => (w >= 768 ? 136 : 0), // center in content column beside 17rem (272px) sidebar
    });
    background.current = bg;
    bg.setVisible(activeRef.current);
    return () => {
      background.current = null;
      bg.destroy();
    };
  }, []);

  useEffect(() => {
    background.current?.setVisible(active);
  }, [active]);

  return null;
}
