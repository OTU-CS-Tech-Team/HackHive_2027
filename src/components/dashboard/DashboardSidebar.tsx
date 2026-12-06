"use client";

import Link from "next/link";
<<<<<<< HEAD
import { LogOut } from "lucide-react";
import { usePathname, useSearchParams } from "next/navigation";
import { signOut } from "@/app/actions/auth";
import { ICONS, TABS, idle, idleIcon, type Tab } from "@/components/dashboard/tabs";

export { TABS, ICONS, idle, idleIcon, type Tab } from "@/components/dashboard/tabs";

=======
import { CalendarDays, ClipboardList, Cpu, IdCard, LogOut, MapPin, Shirt, ShoppingBag, Users, type LucideIcon } from "lucide-react";
import { signOut } from "@/app/actions/auth";
import { createClient } from "@/lib/supabase/server";
import { TABS, type Tab } from "@/lib/dashboard-tabs";

export { TABS, type Tab } from "@/lib/dashboard-tabs";

export const ICONS: Record<Tab, LucideIcon> = {
  schedule: CalendarDays,
  application: ClipboardList,
  team: Users,
  checkout: Cpu,
  hunt: MapPin,
  shop: ShoppingBag,
  bee: Shirt,
  profile: IdCard,
};

type Supabase = Awaited<ReturnType<typeof createClient>>;

// Accepted hackers and admins get the whole hub; everyone else only sees their application.
export async function getAccess(supabase: Supabase, userId: string) {
  const [{ data: admin }, { data: application }] = await Promise.all([
    supabase.from("admin_users").select("user_id").eq("user_id", userId).maybeSingle(),
    supabase.from("applications").select("decision").eq("user_id", userId).maybeSingle(),
  ]);
  const allowed = admin || application?.decision === "accepted" ? (Object.keys(TABS) as Tab[]) : (["application"] as Tab[]);
  return { admin, allowed };
}

>>>>>>> 5b10e9f (Move Profile to end of sidebar and add Profile sub-nav helpers)
// The bee tab puts the whole hub on the wardrobe's dark honeycomb (`dark` on <main>).
const sidebarLabel = "mb-3 px-3 text-sm font-bold tracking-wider text-neutral-500 uppercase dark:text-neutral-400";

function resolveActive(pathname: string, tabParam: string | null): Tab {
  if (pathname.startsWith("/dashboard/team")) return "team";
  if (tabParam && Object.hasOwn(TABS, tabParam)) return tabParam as Tab;
  return "schedule";
}

export function DashboardSidebar({ allowed, active }: { allowed: Tab[]; active?: Tab }) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const current = active ?? resolveActive(pathname, searchParams.get("tab"));
  const beeTheme = current === "bee";

  return (
    <aside
      data-panel
      className={`${
        beeTheme ? "bg-[#0a0a0c] px-4 text-white md:border-white/10" : "bg-white/75 px-4 backdrop-blur-sm md:border-neutral-200"
      } md:sticky md:top-[7.5rem] md:-mb-16 md:h-[calc(100dvh-7.5rem)] md:flex md:flex-col md:border-r md:px-5 md:pb-4 rounded-2xl`}
    >
      <p className={`hidden pt-4 pb-3 text-xs font-bold tracking-wider uppercase md:block ${beeTheme ? "text-neutral-400" : "text-neutral-500"}`}>
        Dashboard
      </p>
      <nav aria-label="Dashboard" className="-mx-4 flex gap-1 overflow-x-auto px-4 pb-1 md:mx-0 md:flex-col md:overflow-visible md:px-0 md:pb-0">
        {allowed.map((key) => {
          const Icon = ICONS[key];
          const isActive = current === key;
          return (
            <Link
              key={key}
              href={key === "team" ? "/dashboard/team" : `/dashboard?tab=${key}`}
              // Per-link prefetch resolves ?tab= URL data ahead of the click (partial prefetching).
              prefetch={true}
              aria-current={isActive ? "page" : undefined}
              className={`flex min-h-12 items-center gap-3 rounded-lg px-3 py-2.5 text-base font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-600 ${
                isActive
                  ? beeTheme
                    ? "bg-amber-400/10 text-amber-300"
                    : "bg-amber-50 text-amber-900 dark:bg-amber-400/10 dark:text-amber-300"
                  : beeTheme
                    ? "text-neutral-400 hover:bg-white/5 hover:text-white"
                    : idle
              }`}
            >
              <Icon
                className={`size-6 shrink-0 ${
                  isActive
                    ? beeTheme
                      ? "text-amber-400"
                      : "text-amber-600 dark:text-amber-400"
                    : beeTheme
                      ? "text-neutral-500"
                      : idleIcon
                }`}
                aria-hidden
              />
              {TABS[key]}
            </Link>
          );
        })}
      </nav>

      {/* Phones already get Log out in the top navbar. */}
      <div className="mt-auto hidden pt-8 md:block">
        <p className={`${sidebarLabel} ${beeTheme ? "text-neutral-400" : ""}`}>Account</p>
        <form action={signOut}>
          <button
            type="submit"
            className={`flex min-h-12 w-full items-center gap-3 rounded-lg px-3 py-2.5 text-base font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-600 ${
              beeTheme ? "text-neutral-400 hover:bg-white/5 hover:text-white" : idle
            }`}
          >
            <LogOut className={`size-6 shrink-0 ${beeTheme ? "text-neutral-500" : idleIcon}`} aria-hidden />
            Log out
          </button>
        </form>
      </div>
    </aside>
  );
}
