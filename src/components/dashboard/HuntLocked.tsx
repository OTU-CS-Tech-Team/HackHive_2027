"use client";

import { useEffect, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { Lock } from "lucide-react";
import { EVENT_OPENS_DAY_LABEL } from "@/lib/event-dates";

const subscribe = (tick: () => void): (() => void) => {
  const id = window.setInterval(tick, 1000);
  return () => window.clearInterval(id);
};

export function HuntLocked({ opensAt }: { opensAt: number }) {
  const router = useRouter();
  // 0 on the server, the real time in the browser (avoids a hydration mismatch)
  const now = useSyncExternalStore(subscribe, () => Math.floor(Date.now() / 1000) * 1000, () => 0);

  // the moment the countdown ends, reload the page data so the tab unlocks by itself
  useEffect(() => {
    if (now !== 0 && now >= opensAt) router.refresh();
  }, [now, opensAt, router]);

  const left = Math.max(0, opensAt - now);
  const d = Math.floor(left / 86_400_000);
  const h = Math.floor(left / 3_600_000) % 24;
  const m = Math.floor(left / 60_000) % 60;
  const s = Math.floor(left / 1000) % 60;

  return (
    <section className="mx-auto max-w-md py-10 text-center">
      <Lock className="mx-auto mb-4 size-12 text-neutral-400" aria-hidden />
      <h2 className="mb-1 text-2xl font-bold">The hunt opens {EVENT_OPENS_DAY_LABEL}</h2>
      <p className="mb-4 text-sm text-neutral-600">Come back then to start the Scavenger Hunt.</p>
      {now !== 0 && (
        <p className="font-mono text-xl tabular-nums" aria-live="off">
          {d}d {String(h).padStart(2, "0")}h {String(m).padStart(2, "0")}m {String(s).padStart(2, "0")}s
        </p>
      )}
    </section>
  );
}