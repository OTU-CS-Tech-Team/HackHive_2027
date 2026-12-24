"use client";

import { useEffect, useRef } from "react";
import { usePathname, useSearchParams } from "next/navigation";

type PendingNavigation = { route: string; startedAt: number };

function routeKey(pathname: string, search: string) {
  return search ? `${pathname}?${search}` : pathname;
}

export function DashboardLoadTiming() {
  const pathname = usePathname();
  const search = useSearchParams().toString();
  const pendingNavigation = useRef<PendingNavigation | null>(null);
  const loggedDocumentLoad = useRef(false);
  const currentRoute = routeKey(pathname, search);

  useEffect(() => {
    if (pathname !== "/dashboard" || loggedDocumentLoad.current) return;
    const navigation = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
    if (!navigation || new URL(navigation.name, window.location.origin).pathname !== "/dashboard") return;

    loggedDocumentLoad.current = true;
    const logLoad = () => {
      const duration = navigation.loadEventEnd > 0
        ? navigation.loadEventEnd - navigation.startTime
        : performance.now() - navigation.startTime;
      console.log("[dashboard] full page load", { durationMs: Number(duration.toFixed(1)) });
    };

    if (document.readyState === "complete") {
      logLoad();
      return;
    }

    window.addEventListener("load", logLoad, { once: true });
    return () => window.removeEventListener("load", logLoad);
  }, [pathname]);

  useEffect(() => {
    const handleClick = (event: MouseEvent) => {
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      if (!(event.target instanceof Element)) return;

      const anchor = event.target.closest("a[href]");
      if (!(anchor instanceof HTMLAnchorElement) || anchor.hasAttribute("download")) return;
      if (anchor.target && anchor.target !== "_self") return;

      const destination = new URL(anchor.href);
      if (destination.origin !== window.location.origin || destination.pathname !== "/dashboard") return;

      const search = destination.searchParams.toString();
      const targetRoute = routeKey(destination.pathname, search);
      const currentSearch = new URLSearchParams(window.location.search).toString();
      if (targetRoute === routeKey(window.location.pathname, currentSearch)) return;

      pendingNavigation.current = { route: targetRoute, startedAt: performance.now() };
    };

    // Capture before Next.js Link handlers prevent the browser's default navigation.
    document.addEventListener("click", handleClick, true);
    return () => document.removeEventListener("click", handleClick, true);
  }, []);

  useEffect(() => {
    const pending = pendingNavigation.current;
    if (pathname !== "/dashboard" || !pending || pending.route !== currentRoute) return;

    pendingNavigation.current = null;
    let firstFrame = 0;
    let secondFrame = 0;
    firstFrame = requestAnimationFrame(() => {
      secondFrame = requestAnimationFrame(() => {
        const duration = performance.now() - pending.startedAt;
        console.log("[dashboard] client navigation", {
          route: pending.route,
          durationMs: Number(duration.toFixed(1)),
        });
      });
    });

    return () => {
      cancelAnimationFrame(firstFrame);
      cancelAnimationFrame(secondFrame);
    };
  }, [currentRoute, pathname]);

  return null;
}
