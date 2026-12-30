"use client";

import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { usePathname, useSearchParams } from "next/navigation";
import { sunflowerBridge } from "@/lib/sunflowerBridge";
import type { SunflowerScene } from "@/components/dashboard/sunflower-scene";
import { PcbBackdrop } from "./PcbBackdrop";
import { PrizeWallBackdrop } from "./PrizeWallBackdrop";
import { WaterfallRegion } from "./WaterfallHost";

const TABS = ["schedule", "application", "team", "checkout", "hunt", "shop", "profile", "passport", "bee"] as const;
const SELECTION_EVENT = "dashboard-background-selection";
const subscribeNoop = () => () => { };
const loadSunflower = () => import("@/components/dashboard/sunflower-scene");

type Selection = {
  tab: string;
  surface: "dashboard" | "team" | "profile";
  requestKey: string;
  zoomEnabled?: boolean;
};

/**
 * Profile-tab background. This component owns everything about the scene's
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
function SunflowerBackground({ zoomEnabled }: { zoomEnabled: boolean }) {
  const hostRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<SunflowerScene | null>(null);
  const zoomEnabledRef = useRef(zoomEnabled);

  const [ready, setReady] = useState(false);
  useEffect(() => {
    zoomEnabledRef.current = zoomEnabled;
  }, [zoomEnabled]);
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
          zoomEnabled: zoomEnabledRef.current,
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
        sceneRef.current = scene;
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

  useEffect(() => {
    sceneRef.current?.setZoomEnabled(zoomEnabled);
  }, [zoomEnabled]);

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
  // false during SSR and hydration, so the portal never touches `document` on the server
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
  // Passport lives under Profile. Normalize the nested view before selection
  // arrives from the frame.
  const urlTab = requestedTab === "profile" && requestedView === "passport" ? "profile" : requestedTab;
  const tab = TABS.find((candidate) => candidate === (selection?.tab ?? urlTab)) ?? "schedule";
  const surface = selection?.surface
    ?? (pathname.startsWith("/dashboard/team/profile") ? "profile" : pathname === "/dashboard/team" ? "team" : "dashboard");
  const activeBackground = surface !== "dashboard"
    ? null
    : tab === "schedule" ? "waterfall-top"
      : tab === "application" ? "waterfall-middle"
        : tab === "checkout" ? "pcb"
          : tab === "shop" ? "prize"
            : tab === "profile" || tab === "passport" ? "sunflower"
              : null;

  // Warm the scene's code once the dashboard is idle, so opening the profile
  // tab doesn't wait on the network.
  useEffect(() => {
    if (surface !== "dashboard") return;
    const warm = () => void loadSunflower().catch(() => { });
    if (typeof requestIdleCallback === "function") {
      const id = requestIdleCallback(warm);
      return () => cancelIdleCallback(id);
    }
    const id = setTimeout(warm, 1500);
    return () => clearTimeout(id);
  }, [surface]);

  useLayoutEffect(() => {
    const backgrounds = document.querySelectorAll<HTMLElement>("[data-dashboard-background]");
    backgrounds.forEach((background) => {
      background.style.visibility =
        activeBackground !== null && background.dataset.dashboardBackground === activeBackground
          ? "visible"
          : "hidden";
    });
  }, [activeBackground]);

  if (surface === "team") {
    return <WaterfallRegion region="bottom" />;
  }

  if (surface !== "dashboard") return null;

  return (
    <>
      <WaterfallRegion region={tab === "schedule" ? "top" : tab === "application" ? "middle" : null} />
      <PcbBackdrop active={tab === "checkout"} />
      <PrizeWallBackdrop active={tab === "shop"} />
      {mounted && (tab === "profile" || tab === "passport") && createPortal(
        <SunflowerBackground zoomEnabled={selection?.zoomEnabled ?? true} />,
        document.body,
      )}
    </>
  );
}

export function DashboardBackgroundSelection({ tab, surface, requestKey, zoomEnabled }: Selection) {
  useLayoutEffect(() => {
    const beeTab = tab === "bee";
    document.body.toggleAttribute("data-dashboard-bee", beeTab);
    // Keep sky glass enabled across every dashboard tab/surface. Toggle in the
    // same layout pass as the backdrop so tab switches never flash a frosted strip.
    document.documentElement.setAttribute("data-nav-sky", "on");
    // Hide the passport from the very first client paint on this tab, so it
    // doesn't flash before the sunflower scene has mounted.
    if (surface === "dashboard" && tab === "passport" && sunflowerBridge.getPhase() === "off") {
      sunflowerBridge.setPhase("loading");
    }

    window.dispatchEvent(new CustomEvent<Selection>(SELECTION_EVENT, {
      detail: { tab, surface, requestKey, zoomEnabled },
    }));
    return () => {
      document.body.removeAttribute("data-dashboard-bee");
      document.documentElement.removeAttribute("data-nav-sky");
    };
  }, [requestKey, surface, tab, zoomEnabled]);
  return null;
}