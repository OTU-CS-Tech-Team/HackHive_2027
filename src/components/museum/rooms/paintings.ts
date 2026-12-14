import type { HackHiveProject } from "@/types/hackhive";
import type { ArchiveCollection } from "@/data/hackhive";
import type { MuseumYear } from "./roomThemes";

export type RoomPainting = {
  id: string;
  title: string;
  kind: "banner" | "project";
  thumbnail?: string;
};

/** Year banner plus up to three winning projects from museum archive data. */
export function paintingsForYear(collections: ArchiveCollection[], year: MuseumYear): RoomPainting[] {
  const collection = collections.find((entry) => entry.year === year);
  const projects = collection?.projects ?? [];
  const winners = pickWinners(projects);
  return [
    { id: `banner-${year}`, title: `${year} HackHive`, kind: "banner" },
    ...winners.map((project) => ({
      id: project.id,
      title: project.title,
      kind: "project" as const,
      thumbnail: project.thumbnail,
    })),
  ];
}

function pickWinners(projects: HackHiveProject[]): HackHiveProject[] {
  const awarded = projects.filter((project) => Boolean(project.award));
  const pool = awarded.length >= 2 ? awarded : projects;
  return pool.slice(0, 3);
}
