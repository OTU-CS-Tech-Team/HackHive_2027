"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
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
  // Legacy ?tab=passport redirects server-side into Profile > Passport.
  if (tabParam === "passport") return allowed.includes("profile") ? "profile" : allowed[0];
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
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <AvatarUpload avatarUrl={avatarUrl} />
            <h1 className="truncate text-xl font-bold">Hey {fullName ?? "hacker"}</h1>
          </div>
          {isAdmin && (
            <Link
              href={previewingHacker ? baseHref : previewHref}
              aria-pressed={previewingHacker}
              className={`rounded border px-3 py-2 text-sm font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-600 ${
                previewingHacker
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
