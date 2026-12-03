"use client";

import { useLayoutEffect, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { PcbBackdrop } from "./PcbBackdrop";
import { PrizeWallBackdrop } from "./PrizeWallBackdrop";
import { WaterfallBackdrop } from "./WaterfallBackdrop";

const TABS = ["schedule", "application", "team", "checkout", "hunt", "shop", "profile", "passport", "bee"] as const;
const SELECTION_EVENT = "dashboard-background-selection";

type Selection = { tab: string; requestKey: string };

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
              : null;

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
