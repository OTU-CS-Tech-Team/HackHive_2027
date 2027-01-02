"use client";

import Link from "next/link";

export function HackerPreviewBar({ exitHref }: { exitHref: string }) {
  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-300 bg-amber-50 px-3.5 py-2 text-sm text-amber-950">
      <span>Viewing as an accepted hacker (UI preview only).</span>
      <Link href={exitHref} className="font-medium underline">
        Exit hacker view
      </Link>
    </div>
  );
}