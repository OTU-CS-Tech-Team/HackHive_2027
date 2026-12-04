"use client";

import { createPortal } from "react-dom";
import dynamic from "next/dynamic";
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { PcbBackdrop } from "./dashboard/PcbBackdrop";
import { PrizeWallBackdrop } from "./dashboard/PrizeWallBackdrop";
import { WaterfallBackdrop } from "./dashboard/WaterfallBackdrop";

const MeadowScene = dynamic(() => import("@/components/landing/MeadowScene"), { ssr: false });
const TABS = ["schedule", "application", "team", "checkout", "hunt", "shop", "profile", "passport", "bee"] as const;
const SELECTION_EVENT = "dashboard-background-selection";
const subscribeNoop = () => () => {};

type Selection = { tab: string; requestKey: string };

export function DashboardBackgroundManager() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const meadowProgress = useRef(0);
  const meadowPointer = useRef({ x: 0, y: 0 });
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
            : tab === "passport" ? "meadow"
              : null;

  useEffect(() => {
    if (pathname === "/dashboard" && tab === "passport") {
      void import("@/components/landing/MeadowScene");
    }
  }, [pathname, tab]);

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
      {mounted && tab === "passport" && createPortal(
        <div
          data-dashboard-background="meadow"
          aria-hidden
          style={{
            position: "fixed",
            inset: -4,
            zIndex: -1,
            overflow: "hidden",
            background: "url(/path/poster.webp) center / cover",
            filter: "brightness(0.65) blur(2px)",
            pointerEvents: "none",
          }}
        >
          <MeadowScene
            className="absolute inset-0"
            progress={meadowProgress}
            pointer={meadowPointer}
          />
        </div>,
        document.body,
      )}
    </>
  );
}

export function DashboardBackgroundSelection({ tab, requestKey }: Selection) {
  useLayoutEffect(() => {
    const beeTab = tab === "bee";
    document.body.toggleAttribute("data-dashboard-bee", beeTab);
    window.dispatchEvent(new CustomEvent<Selection>(SELECTION_EVENT, { detail: { tab, requestKey } }));
    return () => {
      document.body.removeAttribute("data-dashboard-bee");
    };
  }, [requestKey, tab]);
  return null;
}
