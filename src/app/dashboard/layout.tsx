import { Suspense, type ReactNode } from "react";
import { DashboardBackgroundManager } from "@/components/dashboard/DashboardBackgroundManager";
import { WaterfallHost } from "@/components/dashboard/WaterfallHost";
import { DASHBOARD_NAV_SKY_CSS, PageStyle, TRANSPARENT_NAVBAR_CSS } from "@/components/PageStyle";
import { DashboardShell } from "./shell";

export default function DashboardLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <PageStyle css={TRANSPARENT_NAVBAR_CSS} />
      <PageStyle css={DASHBOARD_NAV_SKY_CSS} />
      <WaterfallHost>
        <Suspense fallback={null}>
          <DashboardBackgroundManager />
        </Suspense>
        <Suspense fallback={<main className="mx-auto max-w-6xl px-4 pt-24">Loading…</main>}>
          <DashboardShell>{children}</DashboardShell>
        </Suspense>
      </WaterfallHost>
    </>
  );
}
