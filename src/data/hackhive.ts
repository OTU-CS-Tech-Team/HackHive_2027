import content from './generated/hackhive.json';
import enrichment from './museum-enrichment.json';
import type { HackHiveProject } from '@/types/hackhive';

type Enrichment = Partial<
  Pick<HackHiveProject, 'description' | 'team' | 'techStack' | 'githubUrl' | 'devpostUrl'>
>;

const overlays = enrichment as unknown as Record<string, Enrichment>;

function applyEnrichment(project: HackHiveProject): HackHiveProject {
  const extra = overlays[project.id];
  if (!extra) return project;
  return {
    ...project,
    description: extra.description || project.description,
    team: extra.team ?? project.team,
    techStack: extra.techStack ?? project.techStack,
    githubUrl: extra.githubUrl ?? project.githubUrl,
    devpostUrl: extra.devpostUrl ?? project.devpostUrl,
  };
}

// Generated from the CS Club repository by `npm run museum:sync`, then enriched
// with Devpost descriptions / team / tech via `museum-enrichment.json`.
export const ARCHIVE_YEARS: number[] = content.years;
export const hackhiveProjects: HackHiveProject[] = content.projects.map(applyEnrichment);

export type ArchiveCollection = {
  year: number;
  title: string;
  projects: HackHiveProject[];
};

export function getArchiveCollections(): ArchiveCollection[] {
  return ARCHIVE_YEARS.map((year) => ({
    year,
    title: `${year} HackHive Winners`,
    projects: hackhiveProjects.filter((project) => project.year === year),
  }));
}
