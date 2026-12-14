import type { HackHiveProject } from "@/types/hackhive";

/** Direct YouTube poster URL (hqdefault is 480×360 / 4:3). */
export function youtubePosterUrl(youtubeId: string) {
  return `https://i.ytimg.com/vi/${youtubeId}/hqdefault.jpg`;
}

/**
 * Resolve the best poster URL for a project.
 * Prefer local thumbnail, then YouTube hqdefault. Returns null when neither exists.
 */
export function resolvePosterUrl(project: Pick<HackHiveProject, "thumbnail" | "youtubeId">): string | null {
  if (project.thumbnail) return project.thumbnail;
  if (project.youtubeId) return youtubePosterUrl(project.youtubeId);
  return null;
}

/** Candidate URLs to try in order (local → YouTube). */
export function posterCandidates(project: Pick<HackHiveProject, "thumbnail" | "youtubeId">): string[] {
  const urls: string[] = [];
  if (project.thumbnail) urls.push(project.thumbnail);
  if (project.youtubeId) {
    const yt = youtubePosterUrl(project.youtubeId);
    if (!urls.includes(yt)) urls.push(yt);
  }
  return urls;
}

/**
 * UV repeat/offset so a source image covers a target plane aspect (object-fit: cover).
 */
export function coverUv(
  imageWidth: number,
  imageHeight: number,
  planeAspect: number,
): { repeatX: number; repeatY: number; offsetX: number; offsetY: number } {
  if (imageWidth <= 0 || imageHeight <= 0 || planeAspect <= 0) {
    return { repeatX: 1, repeatY: 1, offsetX: 0, offsetY: 0 };
  }
  const imageAspect = imageWidth / imageHeight;
  if (imageAspect > planeAspect) {
    const repeatX = planeAspect / imageAspect;
    return { repeatX, repeatY: 1, offsetX: (1 - repeatX) / 2, offsetY: 0 };
  }
  const repeatY = imageAspect / planeAspect;
  return { repeatX: 1, repeatY, offsetX: 0, offsetY: (1 - repeatY) / 2 };
}
