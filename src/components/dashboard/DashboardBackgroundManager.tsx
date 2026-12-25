"use client";

import { createPortal } from "react-dom";
import { useEffect, useLayoutEffect, useState, useSyncExternalStore } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { sunflowerBridge } from "@/lib/sunflowerBridge";
import type { SunflowerScene } from "@/components/dashboard/sunflower-scene";
import { PcbBackdrop } from "./PcbBackdrop";
import { PrizeWallBackdrop } from "./PrizeWallBackdrop";
import { WaterfallRegion } from "./WaterfallHost";

const TABS = ["schedule", "application", "team", "checkout", "hunt", "shop", "profile", "passport", "bee"] as const;
const SELECTION_EVENT = "dashboard-background-selection";
const subscribeNoop = () => () => {};
const loadSunflower = () => import("@/components/dashboard/sunflower-scene");

type Selection = { tab: string; surface: "dashboard" | "team" | "profile"; requestKey: string };

function SunflowerBackground() {
  const [hostRef, setHostRef] = useState<HTMLDivElement | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!hostRef) return;
    let cancelled = false;
    let scene: SunflowerScene | null = null;
    const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;

    sunflowerBridge.setPhase("loading");
    sunflowerBridge.setProgress(0);

    loadSunflower()
      .then(({ createSunflowerScene }) => {
        if (cancelled) return;
        scene = createSunflowerScene(hostRef, {
          pointerTarget: "window",
          zoomMs: reduceMotion ? 450 : 1800,
          zoomDiscPx: (w, h) => sunflowerBridge.discDiameter(w, h),
          zoomAnchor: () => sunflowerBridge.getCardCenter(),
          hooks: {
            onReady: () => {
              if (cancelled) return;
              setReady(true);
              sunflowerBridge.setPhase("idle");
            },
            onZoomStart: () => sunflowerBridge.setPhase("zooming-in"),
            onZoomProgress: (eased) => sunflowerBridge.setProgress(eased),
            onZoomComplete: () => sunflowerBridge.setPhase("zoomed"),
            onZoomOutStart: () => sunflowerBridge.setPhase("zooming-out"),
            onZoomOutComplete: () => sunflowerBridge.setPhase("idle"),
            onFrame: () => sunflowerBridge.frame(),
          },
        });
        sunflowerBridge.register({
          zoomIn: () => scene?.zoomIn(),
          zoomOut: () => scene?.zoomOut(),
          getPistilClientCenter: () => scene?.getPistilClientCenter(),
          getPistilClientRadius: () => scene?.getPistilClientRadius(),
        });
      })
      .catch(() => {
        if (!cancelled) sunflowerBridge.setPhase("off");
      });

    return () => {
      cancelled = true;
      scene?.destroy();
      sunflowerBridge.reset();
    };
  }, [hostRef]);

  return (
    <div
      data-dashboard-background="sunflower"
      aria-hidden
      style={{
        position: "fixed",
        inset: 0,
        zIndex: -1,
        overflow: "hidden",
        background: "linear-gradient(#18203a 0%, #7a5f6a 30%, #12301a 30%, #0c1c10 100%)",
        pointerEvents: "none",
      }}
    >
      <div
        ref={setHostRef}
        style={{ position: "absolute", inset: 0, opacity: ready ? 1 : 0, transition: "opacity 700ms ease" }}
      />
    </div>
  );
}

export function DashboardBackgroundManager() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [selection, setSelection] = useState<Selection | null>(null);
  const mounted = useSyncExternalStore(subscribeNoop, () => true, () => false);

  useLayoutEffect(() => {
    const handleSelection = (event: Event) => {
      setSelection((event as CustomEvent<Selection>).detail);
    };
    window.addEventListener(SELECTION_EVENT, handleSelection);
    return () => window.removeEventListener(SELECTION_EVENT, handleSelection);
  }, []);

  const requestedTab = searchParams.get("tab");
  const requestedView = searchParams.get("view");
  const urlTab = requestedTab === "profile" && requestedView === "passport" ? "passport" : requestedTab;
  const tab = TABS.find((candidate) => candidate === (selection?.tab ?? urlTab)) ?? "schedule";
  const surface = selection?.surface
    ?? (pathname.startsWith("/dashboard/team/profile") ? "profile" : pathname === "/dashboard/team" ? "team" : "dashboard");
  const activeBackground = surface !== "dashboard"
    ? null
    : tab === "schedule" ? "waterfall-top"
      : tab === "application" ? "waterfall-middle"
        : tab === "checkout" ? "pcb"
          : tab === "shop" ? "prize"
            : tab === "passport" ? "sunflower"
              : null;

  useEffect(() => {
    if (surface !== "dashboard" || tab !== "passport") return;
    const warm = () => void loadSunflower().catch(() => {});
    if (typeof requestIdleCallback === "function") {
      const id = requestIdleCallback(warm);
      return () => cancelIdleCallback(id);
    }
    const id = setTimeout(warm, 1500);
    return () => clearTimeout(id);
  }, [surface, tab]);

  useLayoutEffect(() => {
    const backgrounds = document.querySelectorAll<HTMLElement>("[data-dashboard-background]");
    backgrounds.forEach((background) => {
      background.style.visibility =
        activeBackground !== null && background.dataset.dashboardBackground === activeBackground
          ? "visible"
          : "hidden";
    });
  }, [activeBackground]);

  if (surface === "team") return <WaterfallRegion region="bottom" />;
  if (surface !== "dashboard") return null;

  return (
    <>
      <WaterfallRegion region={tab === "schedule" ? "top" : tab === "application" ? "middle" : null} />
      <PcbBackdrop active={tab === "checkout"} />
      <PrizeWallBackdrop active={tab === "shop"} />
      {mounted && tab === "passport" && createPortal(<SunflowerBackground />, document.body)}
    </>
  );
}

export function DashboardBackgroundSelection({ tab, surface, requestKey }: Selection) {
  useLayoutEffect(() => {
    document.body.toggleAttribute("data-dashboard-bee", tab === "bee");
    const skyNav = surface === "dashboard" && tab === "schedule";
    document.documentElement.setAttribute("data-nav-sky", skyNav ? "on" : "off");
    if (tab === "passport" && sunflowerBridge.getPhase() === "off") sunflowerBridge.setPhase("loading");
    window.dispatchEvent(new CustomEvent<Selection>(SELECTION_EVENT, { detail: { tab, surface, requestKey } }));
    return () => {
      document.body.removeAttribute("data-dashboard-bee");
      document.documentElement.removeAttribute("data-nav-sky");
    };
  }, [requestKey, surface, tab]);
  return null;
}
