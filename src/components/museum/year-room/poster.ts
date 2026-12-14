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

/**
 * Reject YouTube grey/black/white stub posters (valid 480×360 JPEGs with no real content).
 * Samples a downscaled canvas when available.
 */
export function isStubPoster(
  image: { width: number; height: number },
  sample?: { data: Uint8ClampedArray | Uint8Array; width: number; height: number },
): boolean {
  if (image.width < 120 || image.height < 90) return true;
  if (!sample) return false;
  const { data, width, height } = sample;
  const channels = Math.max(1, Math.floor(data.length / (width * height)));
  let sum = 0;
  let sum2 = 0;
  const n = width * height;
  for (let i = 0; i < data.length; i += channels) {
    const v = channels >= 3 ? (data[i] + data[i + 1] + data[i + 2]) / 3 : data[i];
    sum += v;
    sum2 += v * v;
  }
  const mean = sum / n;
  const variance = sum2 / n - mean * mean;
  if (variance < 1200) return true;
  if (mean < 12 || mean > 240) return true;
  // Near-white YouTube placeholders (EcoSort etc.) often have mild variance.
  if (mean > 210 && variance < 7000) return true;
  return false;
}

/** Tiny YouTube stub JPEGs are often ~1–3KB despite being 480×360. */
export function isStubPosterBytes(byteLength: number) {
  return byteLength > 0 && byteLength < 4000;
}
