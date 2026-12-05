import { Suspense, type ReactNode } from "react";
import { DashboardBackgroundManager } from "@/components/dashboard/DashboardBackgroundManager";
import { WaterfallHost } from "@/components/dashboard/WaterfallHost";




export default function DashboardLayout({ children }: { children: ReactNode }) {
  return (
    <>
    <WaterfallHost>
      <Suspense fallback={null}>
        <DashboardBackgroundManager />
      </Suspense>
      {children}
      </WaterfallHost>
    </>
  );
}
