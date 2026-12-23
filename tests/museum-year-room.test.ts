import { describe, expect, it } from "vitest";
import {
  cameraTargetDistance,
  capZoomDeltaY,
  clampOrbitDistance,
  computeCameraFit,
  computePhoneWallFocus,
  fitForViewportSize,
  isPhoneViewportWidth,
  roomCornersFitViewport,
} from "../src/components/museum/year-room/cameraFit";
import {
  coverUv,
  isStubPoster,
  isStubPosterBytes,
  posterCandidates,
  resolvePosterUrl,
  youtubePosterUrl,
} from "../src/components/museum/year-room/poster";
import { paintingSlotsFor } from "../src/components/museum/year-room/paintingLayout";
import {
  bandsOverlap,
  paintingBands,
  plaqueBands,
  propsOverlapPaintings,
  wallPropBands,
} from "../src/components/museum/year-room/wallOccupancy";
import type { HackHiveProject } from "../src/types/hackhive";
import {
  GALLERY_Y_MAX,
  GALLERY_Y_MIN,
  WALL_HEIGHT,
  type ArchiveYear,
} from "../src/components/museum/year-room/themes";

const sample = (overrides: Partial<HackHiveProject> = {}): HackHiveProject => ({
  id: "demo",
  title: "Demo",
  description: "A project",
  year: 2024,
  ...overrides,
});

describe("resolvePosterUrl", () => {
  it("prefers local thumbnail", () => {
    expect(
      resolvePosterUrl(sample({ thumbnail: "/museum/projects/flash-ai.png", youtubeId: "abc12345678" })),
    ).toBe("/museum/projects/flash-ai.png");
  });

  it("falls back to YouTube maxresdefault", () => {
    expect(resolvePosterUrl(sample({ youtubeId: "dlSGcCcY6I4" }))).toBe(
      "https://i.ytimg.com/vi/dlSGcCcY6I4/maxresdefault.jpg",
    );
  });

  it("returns null with neither", () => {
    expect(resolvePosterUrl(sample())).toBeNull();
  });

  it("lists candidates local then youtube maxres then hq", () => {
    expect(posterCandidates(sample({ thumbnail: "/t.png", youtubeId: "dlSGcCcY6I4" }))).toEqual([
      "/t.png",
      youtubePosterUrl("dlSGcCcY6I4", "maxresdefault"),
      youtubePosterUrl("dlSGcCcY6I4", "hqdefault"),
    ]);
  });
});

describe("isStubPoster", () => {
  it("rejects tiny and uniform images", () => {
    expect(isStubPoster({ width: 40, height: 40 })).toBe(true);
    const black = { data: new Uint8ClampedArray(48 * 36 * 4), width: 48, height: 36 };
    expect(isStubPoster({ width: 480, height: 360 }, black)).toBe(true);
  });

  it("keeps varied images", () => {
    const data = new Uint8ClampedArray(48 * 36 * 4);
    for (let i = 0; i < data.length; i += 4) {
      data[i] = (i * 17) % 255;
      data[i + 1] = (i * 31) % 255;
      data[i + 2] = (i * 47) % 255;
      data[i + 3] = 255;
    }
    expect(isStubPoster({ width: 480, height: 360 }, { data, width: 48, height: 36 })).toBe(false);
  });

  it("rejects tiny YouTube stub payloads", () => {
    expect(isStubPosterBytes(2142)).toBe(true);
    expect(isStubPosterBytes(12000)).toBe(false);
  });
});

describe("coverUv", () => {
  it("crops sides for wide images on tall planes with a slight top bias", () => {
    const uv = coverUv(480, 360, 3 / 4);
    expect(uv.repeatY).toBe(1);
    expect(uv.repeatX).toBeCloseTo((3 / 4) / (480 / 360), 5);
    expect(uv.offsetX).toBeGreaterThan(0);
  });

  it("crops top/bottom for tall images on wide planes, biased toward the top", () => {
    const uv = coverUv(400, 600, 16 / 11);
    expect(uv.repeatX).toBe(1);
    expect(uv.repeatY).toBeLessThan(1);
    // Top-biased crop: offsetY smaller than a pure centre crop.
    const centreOffset = (1 - uv.repeatY) / 2;
    expect(uv.offsetY).toBeLessThan(centreOffset);
  });
});

describe("computeCameraFit", () => {
  const viewports = [
    { width: 1440, height: 900 },
    { width: 1280, height: 720 },
    { width: 820, height: 1180 },
    { width: 390, height: 844 },
  ] as const;

  it("uses the page framing at each viewport so corners stay inside with margin", () => {
    // Years share one cube size today; still assert per year as required.
    const years: ArchiveYear[] = [2024, 2025, 2026];
    for (const year of years) {
      for (const size of viewports) {
        const aspect = size.width / size.height;
        const fit = fitForViewportSize(size);
        const phone = isPhoneViewportWidth(size.width);
        if (phone) {
          // Phone opens closer — full-cube fit still exists for zoom-out, but the
          // default view is intentionally tighter than the 12% margin cube test.
          const full = computeCameraFit(aspect, { marginNdc: 0.12 });
          expect(cameraTargetDistance(fit.position, fit.target)).toBeLessThan(
            cameraTargetDistance(full.position, full.target) * 0.7,
          );
          expect(fit.maxDistance).toBeGreaterThanOrEqual(cameraTargetDistance(full.position, full.target));
        } else {
          // Desktop/tablet use the tighter ~9% NDC margin so taller walls fill the frame.
          expect(roomCornersFitViewport(fit, aspect, 0.09), `${year} ${size.width}x${size.height}`).toBe(
            true,
          );
        }
        expect(fit.maxDistance).toBeGreaterThan(fit.minDistance);
      }
    }
  });

  it("gives tablets the full-cube fit and phones the closer wall focus", () => {
    const tablet = fitForViewportSize({ width: 820, height: 1180 });
    const phone = fitForViewportSize({ width: 390, height: 844 });
    const phoneWall = computePhoneWallFocus(390 / 844);
    expect(isPhoneViewportWidth(820)).toBe(false);
    expect(isPhoneViewportWidth(390)).toBe(true);
    expect(roomCornersFitViewport(tablet, 820 / 1180, 0.09)).toBe(true);
    expect(phone.target[0]).toBeCloseTo(phoneWall.target[0], 5);
    expect(cameraTargetDistance(phone.position, phone.target)).toBeLessThan(
      cameraTargetDistance(tablet.position, tablet.target) * 0.85,
    );
  });

  it("clamps orbit distance so huge zoom jumps cannot leave a broken radius", () => {
    const phone = fitForViewportSize({ width: 390, height: 844 });
    const fitDist = cameraTargetDistance(phone.position, phone.target);
    expect(clampOrbitDistance(1e9, phone.minDistance, phone.maxDistance, fitDist)).toBe(
      phone.maxDistance,
    );
    expect(clampOrbitDistance(0.001, phone.minDistance, phone.maxDistance, fitDist)).toBe(
      phone.minDistance,
    );
    expect(clampOrbitDistance(Number.POSITIVE_INFINITY, phone.minDistance, phone.maxDistance, fitDist)).toBe(
      phone.maxDistance,
    );
    expect(clampOrbitDistance(Number.NaN, phone.minDistance, phone.maxDistance, fitDist)).toBe(fitDist);
    expect(capZoomDeltaY(3000)).toBe(160);
    expect(capZoomDeltaY(-3000)).toBe(-160);
  });
});

describe("taller year-room walls", () => {
  it("keeps walls ~1.5× the old squat height with a raised gallery band", () => {
    // Prior WALL_HEIGHT was 3.8; rooms must no longer read as squat cubes.
    expect(WALL_HEIGHT).toBeGreaterThanOrEqual(5.3);
    expect(WALL_HEIGHT).toBeLessThanOrEqual(6.5);
    expect(GALLERY_Y_MIN).toBeGreaterThan(1.2);
    expect(GALLERY_Y_MAX).toBeLessThan(WALL_HEIGHT);
    expect(GALLERY_Y_MAX - GALLERY_Y_MIN).toBeGreaterThan(3.5);
  });
});

describe("paintingSlotsFor", () => {
  it("keeps both walls flush, even, and evenly spaced in 2024", () => {
    const projects = Array.from({ length: 6 }, (_, i) => sample({ id: `p${i}`, title: `P${i}` }));
    const slots = paintingSlotsFor(2024, projects);
    const left = slots.filter((s) => s.wall === "left");
    const right = slots.filter((s) => s.wall === "right");
    expect(left.length).toBe(3);
    expect(right.length).toBe(3);
    for (const slot of left) {
      expect(slot.position[0]).toBeLessThan(0.15);
      expect(slot.position[2]).toBeGreaterThan(0.6);
      expect(slot.position[1]).toBeCloseTo(left[0].position[1], 5);
      // Raised onto the taller gallery band (was ~2.36 before the wall lift).
      expect(slot.position[1]).toBeGreaterThan(3.0);
      // Hero size: roughly 2× prior area (≥ ~1.7 tall for portrait).
      expect(slot.height).toBeGreaterThan(1.7);
    }
    for (const slot of right) {
      expect(slot.position[2]).toBeLessThan(0.15);
      expect(slot.position[0]).toBeGreaterThan(0.6);
      expect(slot.position[1]).toBeCloseTo(right[0].position[1], 5);
    }
    // No overlaps: consecutive centres are at least one width apart.
    for (let i = 1; i < left.length; i++) {
      expect(left[i].position[2] - left[i - 1].position[2]).toBeGreaterThan(left[i].width * 0.95);
    }
  });

  it("fits nine 2026 projects as large paintings without collisions", () => {
    const projects = Array.from({ length: 9 }, (_, i) => sample({ id: `p${i}`, title: `P${i}`, year: 2026 }));
    const slots = paintingSlotsFor(2026, projects);
    expect(slots).toHaveLength(9);
    for (const slot of slots) {
      expect(slot.height).toBeGreaterThan(1.4);
      expect(slot.width).toBeGreaterThan(1.0);
    }
    expect(propsOverlapPaintings(2026, slots)).toBe(false);
  });

  it("never lets wall props intersect paintings or plaques at any year or project count", () => {
    const years: ArchiveYear[] = [2024, 2025, 2026];
    for (const year of years) {
      // 2024 sconces + 2026 light portal reserve wall bands; 2025 has none.
      if (year === 2024 || year === 2026) expect(wallPropBands(year).length).toBeGreaterThan(0);
      else expect(wallPropBands(year)).toEqual([]);

      for (let count = 1; count <= 10; count++) {
        const projects = Array.from({ length: count }, (_, i) =>
          sample({ id: `${year}-p${i}`, title: `P${i}`, year }),
        );
        const slots = paintingSlotsFor(year, projects);
        expect(propsOverlapPaintings(year, slots)).toBe(false);

        const props = wallPropBands(year);
        const plaques = plaqueBands(slots);
        for (const prop of props) {
          for (const plaque of plaques) {
            expect(bandsOverlap(prop, plaque)).toBe(false);
          }
        }

        // Adjacent painting footprints (frame + light + plaque) must not collide.
        const bands = paintingBands(slots);
        for (let i = 0; i < bands.length; i++) {
          for (let j = i + 1; j < bands.length; j++) {
            expect(bandsOverlap(bands[i], bands[j])).toBe(false);
          }
        }
      }
    }
  });
});

describe("youtubePlaybackKey", () => {
  it("builds a stable iframe key that remounts when playback stops", async () => {
    const { youtubePlaybackKey } = await import("../src/components/museum/year-room/youtubePlayback");
    expect(youtubePlaybackKey("abc12345678", true)).toBe("yt-abc12345678");
    expect(youtubePlaybackKey("abc12345678", false)).toBeNull();
  });
});
