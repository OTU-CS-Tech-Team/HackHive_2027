"use client";

import dynamic from "next/dynamic";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useMemo, useSyncExternalStore } from "react";
import type { ArchiveCollection } from "@/data/hackhive";
import type { HackHiveProject } from "@/types/hackhive";
import { museumProjectHref, museumYearHref, parseMuseumYear } from "./museumNav";
import type { RoomPainting } from "./paintings";
import type { MuseumYear } from "./roomThemes";
import ThreeRoomsScreen from "./ThreeRoomsScreen";

const YearRoomView = dynamic(() => import("./YearRoomView"), { ssr: false, loading: () => <FlowShell /> });
const PaintingPage = dynamic(() => import("./PaintingPage"), { ssr: false, loading: () => <FlowShell /> });

export type MuseumFlowProps = {
  collections: ArchiveCollection[];
};

export default function MuseumFlow({ collections }: MuseumFlowProps) {
  return (
    <Suspense fallback={<FlowShell />}>
      <MuseumFlowInner collections={collections} />
    </Suspense>
  );
}

function MuseumFlowInner({ collections }: MuseumFlowProps) {
  const router = useRouter();
  const params = useSearchParams();
  const year = parseMuseumYear(params.get("year"));
  const projectId = params.get("project");
  const reducedMotion = useReducedMotion();
  const compact = useCompact();

  const project = useMemo(() => {
    if (!year || !projectId) return null;
    return findProject(collections, year, projectId);
  }, [collections, year, projectId]);

  const openPainting = useCallback(
    (painting: RoomPainting) => {
      if (!year || painting.kind !== "project") return;
      const id = painting.projectId ?? painting.id;
      router.push(museumProjectHref(year, id), { scroll: false });
    },
    [router, year],
  );

  // Invalid project id → fall back to the year room.
  useEffect(() => {
    if (year && projectId && !project) {
      router.replace(museumYearHref(year), { scroll: false });
    }
  }, [year, projectId, project, router]);

  if (year && project) {
    return <PaintingPage year={year} project={project} />;
  }

  if (year) {
    return (
      <YearRoomView
        year={year}
        collections={collections}
        compact={compact}
        reducedMotion={reducedMotion}
        onSelectPainting={openPainting}
      />
    );
  }

  return <ThreeRoomsScreen collections={collections} />;
}

function findProject(collections: ArchiveCollection[], year: MuseumYear, projectId: string): HackHiveProject | null {
  const collection = collections.find((entry) => entry.year === year);
  return collection?.projects.find((project) => project.id === projectId) ?? null;
}

function FlowShell() {
  return (
    <div
      aria-hidden="true"
      style={{
        minHeight: "calc(100svh - 64px)",
        background: "linear-gradient(180deg, #666 0%, #1a1a1a 55%, #000 100%)",
      }}
    />
  );
}

function subscribeReduced(onChange: () => void) {
  const query = window.matchMedia("(prefers-reduced-motion: reduce)");
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

function reducedSnapshot() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function useReducedMotion() {
  return useSyncExternalStore(subscribeReduced, reducedSnapshot, () => false);
}

function useCompact() {
  return useSyncExternalStore(
    (onChange) => {
      const query = window.matchMedia("(max-width: 720px)");
      query.addEventListener("change", onChange);
      return () => query.removeEventListener("change", onChange);
    },
    () => window.matchMedia("(max-width: 720px)").matches,
    () => false,
  );
}
