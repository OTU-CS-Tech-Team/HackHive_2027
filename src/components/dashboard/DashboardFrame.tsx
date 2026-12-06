"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { Hexagon } from "lucide-react";
import type { ReactNode } from "react";
import { AvatarUpload } from "@/components/AvatarUpload";
import { BackgroundToggle } from "@/components/dashboard/BackgroundToggle";
import { DashboardSidebar } from "@/components/dashboard/DashboardSidebar";
import { HackerPreviewBar } from "@/components/dashboard/HackerPreviewBar";
import { TABS, type Tab } from "@/components/dashboard/tabs";
import beeStyles from "@/app/dashboard/avatar/avatar.module.css";

const FRAMED: Tab[] = ["schedule", "application", "checkout", "shop", "hunt"];

function resolveTab(pathname: string, tabParam: string | null, allowed: Tab[]): Tab {
  if (pathname.startsWith("/dashboard/team")) return "team";
  const wanted = tabParam && Object.hasOwn(TABS, tabParam) ? (tabParam as Tab) : "schedule";
  return allowed.includes(wanted) ? wanted : allowed[0];
}

export function DashboardFrame({
  allowed,
  isAdmin,
  fullName,
  avatarUrl,
  children,
}: {
  allowed: Tab[];
  isAdmin: boolean;
  fullName: string | null;
  avatarUrl: string | null;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const requestedPreview = searchParams.get("preview");
  const tab = resolveTab(pathname, searchParams.get("tab"), allowed);
  const previewingHacker = isAdmin && requestedPreview === "hacker";
  const effectiveAdmin = isAdmin && !previewingHacker;
  const beeTheme = tab === "bee";
  const framed = FRAMED.includes(tab);

  const baseHref = "/dashboard?tab=schedule";
  const previewHref = "/dashboard?preview=hacker";

  return (
    <main className={`pt-24 pb-16 md:grid md:grid-cols-[17rem_minmax(0,1fr)] ${beeTheme ? `${beeStyles.page} relative z-10` : ""}`}>
      {framed && <BackgroundToggle />}
      <DashboardSidebar allowed={allowed} active={tab} />

      <div
        data-panel
        className={`relative z-10 mx-auto mt-6 w-fit max-w-4xl min-w-0 px-4 md:mt-0 md:px-8 ${framed ? "rounded-2xl bg-white/75 py-4 shadow-lg backdrop-blur-sm" : ""}`}
      >
        {previewingHacker && <HackerPreviewBar exitHref={baseHref} />}

        <header className={`mb-6 flex flex-wrap items-center gap-3 border-b pb-4 ${beeTheme ? "border-white/15 text-white" : "border-neutral-200"}`}>
          <div className="flex min-w-0 items-center gap-3 md:mr-[150px]">
            <AvatarUpload avatarUrl={avatarUrl} />
            <h1 className="truncate text-xl font-bold">Hey {fullName ?? "hacker"}</h1>
          </div>
          {allowed.includes("passport") && (
            <Link
              href={previewingHacker ? previewHref : "/dashboard?tab=passport"}
              prefetch={true}
              aria-current={tab === "passport" ? "page" : undefined}
              className={`flex items-center gap-2 rounded-lg border px-3 py-2 font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-600 ${tab === "passport"
                  ? "border-amber-300 bg-amber-50 text-amber-900"
                  : "border-neutral-200 text-neutral-550 hover:bg-neutral-100 hover:text-neutral-900"
                }`}
            >
              <Hexagon className={`size-5 shrink-0 ${tab === "passport" ? "text-amber-600" : "text-neutral-500"}`} aria-hidden />
              {TABS.passport}
            </Link>
          )}
          {isAdmin && (
            <Link
              href={previewingHacker ? baseHref : previewHref}
              aria-pressed={previewingHacker}
              className={`rounded border px-3 py-2 text-sm font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-600 ${previewingHacker
                  ? "border-amber-400 bg-amber-100 text-amber-950"
                  : "border-neutral-300 text-neutral-550 hover:bg-neutral-100"
                }`}
            >
              {previewingHacker ? "Exit hacker view" : "View as hacker"}
            </Link>
          )}
          {effectiveAdmin && (
            <Link
              href="/admin"
              className="rounded border px-4 py-2 transition-colors hover:border-neutral-900 hover:bg-neutral-900 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-600"
            >
              Admin
            </Link>
          )}
        </header>

        {children}
      </div>
    </main>
  );
}
