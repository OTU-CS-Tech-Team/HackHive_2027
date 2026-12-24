"use client";

import { useEffect, useRef } from "react";
import { PCBBackground } from "@/lib/pcb-background";

export function PcbBackdrop({ active }: { active: boolean }) {
  const hostRef = useRef<HTMLDivElement>(null);
  const backgroundRef = useRef<PCBBackground | null>(null);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    const bg = new PCBBackground(host, {
      traceWidth: 3.5,
      cell: 16,
      colors: {
        board: "#0f2c24",
        trace: "#16805f",
        traceHighlight: "#3cc79b",
        pad: "#1ca67c",
        chip: "#143a31",
        chipEdge: "#2f7a63",
        pin: "#45b58d",
        signal: "#5dffc4",
      },
    });
    backgroundRef.current = bg;

    return () => {
      backgroundRef.current = null;
      bg.destroy();
    };
  }, []);

  // Keep the background instance's visibility in sync with the active tab prop
  useEffect(() => {
    backgroundRef.current?.setVisible(active);
  }, [active]);

  return (
    <div
      data-dashboard-background="pcb"
      aria-hidden
      style={{
        position: "fixed",
        inset: 0,
        zIndex: -1,
        overflow: "hidden",
        pointerEvents: "none",
        visibility: active ? "visible" : "hidden",
      }}
    >
      <div
        ref={hostRef}
        style={{
          position: "absolute",
          inset: 0,
        }}
      />
    </div>
  );
}