/** Stable iframe key while playing; null when stopped so React unmounts the embed. */
export function youtubePlaybackKey(youtubeId: string | undefined, playing: boolean): string | null {
  if (!playing || !youtubeId) return null;
  return `yt-${youtubeId}`;
}
