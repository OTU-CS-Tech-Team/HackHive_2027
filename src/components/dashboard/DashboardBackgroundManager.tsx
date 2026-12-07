"use client";

import { useLayoutEffect, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { PcbBackdrop } from "./PcbBackdrop";
import { PrizeWallBackdrop } from "./PrizeWallBackdrop";
import { WaterfallRegion } from "./WaterfallHost";

const TABS = ["schedule", "application", "team", "checkout", "hunt", "shop", "profile", "passport", "bee"] as const;
const SELECTION_EVENT = "dashboard-background-selection";


type Selection = { tab: string; surface: "dashboard" | "team" | "profile"; requestKey: string };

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


export function DashboardBackgroundManager() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [selection, setSelection] = useState<Selection | null>(null);

  useLayoutEffect(() => {
    const handleSelection = (event: Event) => {
      setSelection((event as CustomEvent<Selection>).detail);
    };
    window.addEventListener(SELECTION_EVENT, handleSelection);
    return () => window.removeEventListener(SELECTION_EVENT, handleSelection);
  }, []);

  const requestedTab = searchParams.get("tab");
  const requestedView = searchParams.get("view");
  // Passport lives under Profile. The frame also sends tab "passport" for that view.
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
      
    </>
  );
}

export function DashboardBackgroundSelection({ tab, surface, requestKey }: Selection) {
  useLayoutEffect(() => {
    const beeTab = tab === "bee";
    document.body.toggleAttribute("data-dashboard-bee", beeTab);
    // Sky glass matches waterfall-top only. Toggle in the same layout pass as the
    // backdrop so tab switches never flash the frosted strip over a dark scene.
    const skyNav = surface === "dashboard" && tab === "schedule";
    document.documentElement.setAttribute("data-nav-sky", skyNav ? "on" : "off");
    // Hide the passport from the very first client paint on this tab, so it
    // doesn't flash before the sunflower scene has mounted.

    window.dispatchEvent(new CustomEvent<Selection>(SELECTION_EVENT, { detail: { tab, surface, requestKey } }));
    return () => {
      document.body.removeAttribute("data-dashboard-bee");
      document.documentElement.removeAttribute("data-nav-sky");
    };
  }, [requestKey, surface, tab]);
  return null;
}
