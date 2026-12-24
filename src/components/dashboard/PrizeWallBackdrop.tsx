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
    });
    background.current = bg;
    const syncPrices = () => {
      const prices = Array.from(document.querySelectorAll<HTMLElement>("[data-shop-cost]"))
        .map((item) => Number(item.dataset.shopCost))
        .filter((cost) => Number.isFinite(cost));
      bg.setPrices(prices);
    };
    syncPrices();
    const observer = new MutationObserver(syncPrices);
    observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["data-shop-cost"] });
    bg.setVisible(activeRef.current);
    return () => {
      observer.disconnect();
      background.current = null;
      bg.destroy();
    };
  }, []);

  useEffect(() => {
    background.current?.setVisible(active);
  }, [active]);

  return null;
}
