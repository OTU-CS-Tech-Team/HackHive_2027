import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { YearRoomExperience, ARCHIVE_ROUTE_YEARS, isArchiveYear } from "@/components/museum/year-room";
import { getArchiveCollections } from "@/data/hackhive";

type Params = Promise<{ year: string }>;

// Year rooms are fully static once params resolve; keep validation quiet while Suspense streams.
export const instant = false;

export function generateStaticParams() {
  return ARCHIVE_ROUTE_YEARS.map((year) => ({ year: String(year) }));
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { year } = await params;
  if (!isArchiveYear(year)) return { title: "HackHive Museum" };
  return {
    title: `${year} HackHive Museum`,
    description: `Explore the ${year} HackHive museum room and its winning projects.`,
  };
}

export default function YearRoomPage({ params }: { params: Params }) {
  return (
    <Suspense fallback={<main style={{ minHeight: "100svh", background: "#050505" }} />}>
      <YearRoom params={params} />
    </Suspense>
  );
}

async function YearRoom({ params }: { params: Params }) {
  const { year: raw } = await params;
  if (!isArchiveYear(raw)) notFound();
  const year = Number(raw) as 2024 | 2025 | 2026;
  const collection = getArchiveCollections().find((entry) => entry.year === year);
  if (!collection) notFound();

  return <YearRoomExperience year={year} projects={collection.projects} />;
}
