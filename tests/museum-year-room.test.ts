import { describe, expect, it } from "vitest";
import { cameraWorldDistance, computeCameraFit } from "../src/components/museum/year-room/cameraFit";
import {
  coverUv,
  posterCandidates,
  resolvePosterUrl,
  youtubePosterUrl,
} from "../src/components/museum/year-room/poster";
import { paintingSlotsFor } from "../src/components/museum/year-room/paintingLayout";
import type { HackHiveProject } from "../src/types/hackhive";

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

  it("falls back to YouTube hqdefault", () => {
    expect(resolvePosterUrl(sample({ youtubeId: "dlSGcCcY6I4" }))).toBe(
      "https://i.ytimg.com/vi/dlSGcCcY6I4/hqdefault.jpg",
    );
  });

  it("returns null with neither", () => {
    expect(resolvePosterUrl(sample())).toBeNull();
  });

  it("lists candidates local then youtube", () => {
    expect(posterCandidates(sample({ thumbnail: "/t.png", youtubeId: "dlSGcCcY6I4" }))).toEqual([
      "/t.png",
      youtubePosterUrl("dlSGcCcY6I4"),
    ]);
  });
});

describe("coverUv", () => {
  it("crops sides for wide images on tall planes", () => {
    const uv = coverUv(480, 360, 3 / 4);
    expect(uv.repeatY).toBe(1);
    expect(uv.repeatX).toBeCloseTo((3 / 4) / (480 / 360), 5);
    expect(uv.offsetX).toBeGreaterThan(0);
  });

  it("crops top/bottom for tall images on wide planes", () => {
    const uv = coverUv(400, 600, 16 / 11);
    expect(uv.repeatX).toBe(1);
    expect(uv.repeatY).toBeLessThan(1);
  });
});

describe("computeCameraFit", () => {
  it("pulls farther on portrait phones than desktop", () => {
    const phone = computeCameraFit(390 / 844);
    const desktop = computeCameraFit(1440 / 900);
    expect(phone.distance).toBeGreaterThan(desktop.distance);
    expect(phone.minDistance).toBeGreaterThan(0);
    expect(phone.maxDistance).toBeGreaterThan(phone.minDistance);
  });

  it("keeps tablet wider than phone min zoom clamp", () => {
    const tablet = computeCameraFit(820 / 1180);
    const phone = computeCameraFit(390 / 844);
    expect(phone.minDistance).toBeGreaterThanOrEqual(tablet.minDistance * 0.9);
  });

  it("world distance matches isometric placement", () => {
    const fit = computeCameraFit(1.6);
    const world = cameraWorldDistance(fit.distance, fit.height);
    expect(world).toBeGreaterThan(fit.minDistance * 0.9);
    expect(world).toBeLessThan(fit.maxDistance);
  });
});

describe("paintingSlotsFor", () => {
  it("keeps left-wall paintings clear of the arch zone", () => {
    const projects = Array.from({ length: 6 }, (_, i) => sample({ id: `p${i}`, title: `P${i}` }));
    const slots = paintingSlotsFor(2024, projects);
    const left = slots.filter((s) => s.wall === "left");
    expect(left.length).toBeGreaterThan(0);
    for (const slot of left) {
      expect(slot.position[2]).toBeGreaterThan(3.2);
    }
  });
});
