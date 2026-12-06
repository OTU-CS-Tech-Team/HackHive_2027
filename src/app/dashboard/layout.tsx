import { Suspense, type ReactNode } from "react";
import { DashboardBackgroundManager } from "@/components/dashboard/DashboardBackgroundManager";
import { WaterfallHost } from "@/components/dashboard/WaterfallHost";
import { PageStyle, TRANSPARENT_NAVBAR_CSS } from "@/components/PageStyle";

export default function DashboardLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <PageStyle css={TRANSPARENT_NAVBAR_CSS} />
      <WaterfallHost>
        <Suspense fallback={null}>
          <DashboardBackgroundManager />
        </Suspense>
        {children}
      </WaterfallHost>
    </>
  );
}
