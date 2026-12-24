"use client";
 
import { createPortal } from "react-dom";
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { sunflowerBridge } from "@/lib/sunflowerBridge";
import type { SunflowerScene } from "@/components/dashboard/sunflower-scene";
import { PcbBackdrop } from "./PcbBackdrop";
import { PrizeWallBackdrop } from "./PrizeWallBackdrop";
import { WaterfallBackdrop } from "./WaterfallBackdrop";
 
const TABS = ["schedule", "application", "team", "checkout", "hunt", "shop", "profile", "passport", "bee"] as const;
const SELECTION_EVENT = "dashboard-background-selection";
const subscribeNoop = () => () => {};
const loadSunflower = () => import("@/components/dashboard/sunflower-scene");
 
type Selection = { tab: string; requestKey: string };
 
/**
 * Passport-tab background. This component owns everything about the scene's
 * lifecycle:
 *   - LOADING: the scene module is dynamically imported; until its first frame
 *     is drawn, a flat sky/field gradient shows and the passport stays hidden
 *     (phase "loading"). If the import fails the phase drops to "off" and the
 *     passport shows normally, so the tab never ends up empty.
 *   - ANIMATION: the scene reports zoom progress; it is mirrored into the
 *     --sunflower-e CSS variable (see sunflowerBridge) which Passport uses to
 *     fade in/out. Phase changes are published through the bridge.
 *   - CLEANUP: unmounting destroys the canvas + rAF loop and resets the bridge.
 */
function SunflowerBackground() {
  const hostRef = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);
 
  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    let cancelled = false;
    let scene: SunflowerScene | null = null;
    const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
 
    sunflowerBridge.setPhase("loading");
    sunflowerBridge.setProgress(0);
 
    loadSunflower()
      .then(({ createSunflowerScene }) => {
        if (cancelled) return;
        scene = createSunflowerScene(host, {
          pointerTarget: "window", // this layer sits at z-index -1 with pointer-events: none
          zoomMs: reduceMotion ? 450 : 1800,
          // zoom until the dark center disc holds the passport card, centered on it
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
  }, []);
 
  return (
    <div
      data-dashboard-background="sunflower"
      aria-hidden
      style={{
        position: "fixed",
        inset: 0,
        zIndex: -1,
        overflow: "hidden",
        // Shown while the scene loads. Swap for a real poster image if you like.
        background: "linear-gradient(#18203a 0%, #7a5f6a 30%, #12301a 30%, #0c1c10 100%)",
        pointerEvents: "none",
      }}
    >
      <div
        ref={hostRef}
        style={{
          position: "absolute",
          inset: 0,
          opacity: ready ? 1 : 0,
          transition: "opacity 700ms ease",
        }}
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
  const requestedPreview = searchParams.get("preview");
  const requestKey = `${requestedTab ?? ""}|${requestedPreview ?? ""}`;
  const resolvedTab = selection?.requestKey === requestKey ? selection.tab : requestedTab;
  const tab = TABS.find((candidate) => candidate === resolvedTab) ?? "schedule";
  const activeBackground = pathname !== "/dashboard"
    ? null
    : tab === "schedule" ? "waterfall-top"
      : tab === "application" ? "waterfall-middle"
        : tab === "checkout" ? "pcb"
          : tab === "shop" ? "prize"
            : tab === "passport" ? "sunflower"
              : null;
 
  // Warm the scene's code once the dashboard is idle, so opening the passport
  // tab doesn't wait on the network.
  useEffect(() => {
    if (pathname !== "/dashboard") return;
    const warm = () => void loadSunflower().catch(() => {});
    if (typeof requestIdleCallback === "function") {
      const id = requestIdleCallback(warm);
      return () => cancelIdleCallback(id);
    }
    const id = setTimeout(warm, 1500);
    return () => clearTimeout(id);
  }, [pathname]);
 
  useLayoutEffect(() => {
    const backgrounds = document.querySelectorAll<HTMLElement>("[data-dashboard-background]");
    backgrounds.forEach((background) => {
      background.style.visibility = "hidden";
    });
    if (activeBackground) {
      document.querySelector<HTMLElement>(`[data-dashboard-background="${activeBackground}"]`)?.style.setProperty("visibility", "visible");
    }
  }, [activeBackground]);

  if (pathname !== "/dashboard") return null;
 
  return (
    <>
      <WaterfallBackdrop region="top" active={tab === "schedule"} />
      <WaterfallBackdrop region="middle" active={tab === "application"} />
      <PcbBackdrop active={tab === "checkout"} />
      <PrizeWallBackdrop active={tab === "shop"} />
      {mounted && tab === "passport" && createPortal(<SunflowerBackground />, document.body)}
    </>
  );
}
 
export function DashboardBackgroundSelection({ tab, requestKey }: Selection) {
  useLayoutEffect(() => {
    const beeTab = tab === "bee";
    document.body.toggleAttribute("data-dashboard-bee", beeTab);
    // Hide the passport from the very first client paint on this tab, so it
    // doesn't flash before the sunflower scene has mounted.
    if (tab === "passport" && sunflowerBridge.getPhase() === "off") sunflowerBridge.setPhase("loading");
    window.dispatchEvent(new CustomEvent<Selection>(SELECTION_EVENT, { detail: { tab, requestKey } }));
    return () => {
      document.body.removeAttribute("data-dashboard-bee");
    };
  }, [requestKey, tab]);
  return null;
}
 