"use client";

import { useState, useTransition } from "react";
import { syncIndemnificationsToDrive } from "./actions";

const button =
  "inline-flex min-h-11 items-center justify-center rounded-md border border-neutral-900 bg-neutral-900 px-4 py-2 text-sm font-medium text-white hover:bg-neutral-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-600 disabled:cursor-not-allowed disabled:opacity-50";

// Syncs in batches (each a separate request, so none hits the time limit) until
// nothing is left or a whole batch fails (e.g. Drive is down or misconfigured).
export function DriveSync({ count }: { count: number | null }) {
  const [pending, startTransition] = useTransition();
  const [progress, setProgress] = useState<string | null>(null);

  const run = () =>
    startTransition(async () => {
      let synced = 0;
      let failed = 0;
      setProgress("Syncing…");
      try {
        for (;;) {
          const result = await syncIndemnificationsToDrive();
          if (result.remaining < 0) {
            setProgress(result.message);
            return;
          }
          synced += result.synced;
          failed += result.failed;
          if (result.remaining === 0 || result.synced === 0) {
            setProgress(
              result.remaining === 0
                ? `Done: synced ${synced}${failed ? `, ${failed} failed` : ""}.`
                : `Synced ${synced}; ${result.remaining} still failing. Check the server logs and try again later.`,
            );
            return;
          }
          setProgress(`Syncing… ${synced} done, ${result.remaining} left${failed ? `, ${failed} failed so far` : ""}`);
        }
      } catch {
        setProgress(`Stopped after ${synced}. Refresh and try again.`);
      }
    });

  return (
    <div className="flex flex-col items-start gap-2">
      <button type="button" onClick={run} disabled={pending} className={button}>
        {pending ? "Syncing…" : "Sync PDFs to Drive"}
      </button>
      <p role="status" className="text-sm text-neutral-600">
        {progress ?? (count === null ? "Couldn't count PDFs waiting for Drive." : count === 0 ? "Every PDF is in Drive." : `${count} PDF${count === 1 ? "" : "s"} not in Drive yet.`)}
      </p>
    </div>
  );
}
