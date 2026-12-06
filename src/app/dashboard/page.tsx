import type { Metadata } from "next";

export const metadata: Metadata = { title: "Dashboard | HackHive 2027" };

// The shell in the layout already has every panel. This page only exists so
// /dashboard?tab= keeps a URL. It must stay free of searchParams and cookies,
// or each tab click renders again on the server.
export default function DashboardPage() {
  return null;
}
