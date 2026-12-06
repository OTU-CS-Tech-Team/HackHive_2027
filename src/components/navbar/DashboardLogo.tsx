"use client";

import { usePathname } from "next/navigation";

export default function DashboardLogo() {
  const pathname = usePathname();
  // Previously showed the logo only on dashboard pages. Now hidden per design request.
  // Keep the component (instead of removing it from Navbar) so the mobile menu spacing stays consistent.
  if (!pathname.startsWith("/dashboard")) return null;
  // On dashboard pages, hide the logo and wordmark from the top-left
  return null;
}