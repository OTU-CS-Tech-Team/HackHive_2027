import { Suspense, type ReactNode } from "react";
import { DashboardBackgroundManager } from "@/components/dashboard/DashboardBackgroundManager";
import { WaterfallHost } from "@/components/dashboard/WaterfallHost";
import { PageStyle } from "@/components/PageStyle";

const NAVBAR_OVER_DASHBOARD = `
html [data-navbar-shell] { background: transparent; }
html [data-navbar-shell]::before {
  content: "";
  position: absolute;
  z-index: -1;
  inset: 0;
  pointer-events: none;
  background: linear-gradient(to bottom, rgba(226, 242, 248, 0.78) 0%, rgba(226, 242, 248, 0.42) 46%, rgba(226, 242, 248, 0) 100%);
  -webkit-backdrop-filter: blur(14px) saturate(1.2);
  backdrop-filter: blur(14px) saturate(1.2);
  -webkit-mask-image: linear-gradient(to bottom, #000 0%, #000 58%, transparent 100%);
  mask-image: linear-gradient(to bottom, #000 0%, #000 58%, transparent 100%);
}`;

export default function DashboardLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <PageStyle css={NAVBAR_OVER_DASHBOARD} />
      <WaterfallHost>
        <Suspense fallback={null}>
          <DashboardBackgroundManager />
        </Suspense>
        {children}
      </WaterfallHost>
    </>
  );
}
