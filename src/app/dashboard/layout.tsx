import { Suspense, type ReactNode } from "react";
import { DashboardBackgroundManager } from "@/components/dashboard/DashboardBackgroundManager";

export default function DashboardLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <Suspense fallback={null}>
        <DashboardBackgroundManager />
      </Suspense>
      {children}
    </>
  );
}
