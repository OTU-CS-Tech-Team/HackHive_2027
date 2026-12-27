import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import DecisionDemo from "./demo";

export const metadata: Metadata = {
  title: "Decision animation preview | HackHive 2027",
};

export default function DecisionPrototypePage() {
  if (process.env.VERCEL_ENV === "production" || process.env.NODE_ENV === "production") notFound();
  return (
    <Suspense fallback={null}>
      <DecisionDemo />
    </Suspense>
  );
}
