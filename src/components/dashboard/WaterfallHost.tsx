"use client";

import { createContext, useContext, useLayoutEffect, useState, type ReactNode } from "react";
import { WaterfallBackdrop } from "@/components/dashboard/WaterfallBackdrop";
import type { Region } from "@/lib/waterfall-scene";

const SetRegion = createContext<((region: Region | null) => void) | null>(null);

/** Goes in app/dashboard/layout.tsx. Owns the ONE backdrop, which survives page changes. */
export function WaterfallHost({ children }: { children: ReactNode }) {
  const [region, setRegion] = useState<Region | null>(null);
  return (
    <SetRegion.Provider value={setRegion}>
      {/* null removes the canvas and its scene completely */}
      {region && <WaterfallBackdrop region={region} />}
      {children}
    </SetRegion.Provider>
  );
}

/** Pages render this to ask for a view. region={null} means no waterfall. It draws nothing itself. */
export function WaterfallRegion({ region }: { region: Region | null }) {
  const set = useContext(SetRegion);
  useLayoutEffect(() => {
    if (!set) return;
    set(region);
    // Leaving the page removes the waterfall. If the next page also asks for one, both
    // updates land in the same render, so the canvas stays and the camera glides.
    return () => set(null);
  }, [set, region]);
  return null;
}