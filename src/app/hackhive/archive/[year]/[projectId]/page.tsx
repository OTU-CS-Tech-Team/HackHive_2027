import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ProjectView, ARCHIVE_ROUTE_YEARS, isArchiveYear } from "@/components/museum/year-room";
import { getArchiveCollections, hackhiveProjects } from "@/data/hackhive";

type Params = Promise<{ year: string; projectId: string }>;

export const instant = false;

export function generateStaticParams() {
  return ARCHIVE_ROUTE_YEARS.flatMap((year) => {
    const collection = getArchiveCollections().find((entry) => entry.year === year);
    return (collection?.projects ?? []).map((project) => ({
      year: String(year),
      projectId: project.id,
    }));
  });
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { year, projectId } = await params;
  const project = hackhiveProjects.find((entry) => entry.id === projectId && String(entry.year) === year);
  if (!project) return { title: "HackHive project" };
  return {
    title: `${project.title} · ${year} HackHive`,
    description: project.description,
  };
}

export default function ProjectPage({ params }: { params: Params }) {
  return (
    <Suspense fallback={<main style={{ minHeight: "100svh", background: "#050505" }} />}>
      <Project params={params} />
    </Suspense>
  );
}

async function Project({ params }: { params: Params }) {
  const { year: raw, projectId } = await params;
  if (!isArchiveYear(raw)) notFound();
  const year = Number(raw) as 2024 | 2025 | 2026;
  const project = hackhiveProjects.find((entry) => entry.id === projectId && entry.year === year);
  if (!project) notFound();

  return <ProjectView year={year} project={project} />;
}
