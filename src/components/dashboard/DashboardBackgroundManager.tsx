"use client";

import { createPortal } from "react-dom";
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { PcbBackdrop } from "./PcbBackdrop";
import { PrizeWallBackdrop } from "./PrizeWallBackdrop";
import { WaterfallRegion } from "./WaterfallHost";

const TABS = ["schedule", "application", "team", "checkout", "hunt", "shop", "bee", "profile", "passport"] as const;
const SELECTION_EVENT = "dashboard-background-selection";
const subscribeNoop = () => () => { };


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
  const requestedPreview = searchParams.get("preview");
  const requestKey = `${requestedTab ?? ""}|${requestedView ?? ""}|${requestedPreview ?? ""}`;
  const resolvedTab = selection?.requestKey === requestKey ? selection.tab : requestedTab;
  // Passport lives under Profile (?tab=profile&view=passport); keep old ?tab=passport working too.
  const onPassport =
    resolvedTab === "passport" || (resolvedTab === "profile" && requestedView === "passport") || selection?.tab === "passport";
  const tab = TABS.find((candidate) => candidate === resolvedTab) ?? "schedule";
  const activeBackground = pathname !== "/dashboard"
    ? null
    : tab === "schedule" ? "waterfall-top"
      : tab === "application" ? "waterfall-middle"
        : tab === "checkout" ? "pcb"
          : tab === "shop" ? "prize"
            : onPassport ? "sunflower"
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

  if (pathname !== "/dashboard") return null;

 return (
    <>
      <WaterfallRegion region={tab === "schedule" ? "top" : tab === "application" ? "middle" : null} />
      <PcbBackdrop active={tab === "checkout"} />
      <PrizeWallBackdrop active={tab === "shop"} />
      
    </>
  );
}

export function DashboardBackgroundSelection({ tab, requestKey }: Selection) {
  useLayoutEffect(() => {
    const beeTab = tab === "bee";
    document.body.toggleAttribute("data-dashboard-bee", beeTab);
    // Hide the passport from the very first client paint on this tab, so it
    // doesn't flash before the sunflower scene has mounted.

    window.dispatchEvent(new CustomEvent<Selection>(SELECTION_EVENT, { detail: { tab, requestKey } }));
    return () => {
      document.body.removeAttribute("data-dashboard-bee");
    };
  }, [requestKey, tab]);
  return null;
}
