"use client";

import { Component, type ReactNode, useMemo, useState, useSyncExternalStore } from "react";
import { Canvas } from "@react-three/fiber";
import type { HackHiveProject } from "@/types/hackhive";
import RoomScene from "./RoomScene";
import { ROOM_SIZE, type YearTheme } from "./themes";
import styles from "./year-room.module.css";

type YearRoomCanvasProps = {
  theme: YearTheme;
  projects: HackHiveProject[];
  hoveredId: string | null;
  onHover: (id: string | null) => void;
  onSelect: (id: string) => void;
};

function subscribeReduced(onChange: () => void) {
  const query = window.matchMedia("(prefers-reduced-motion: reduce)");
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

function reducedSnapshot() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function subscribeNarrow(onChange: () => void) {
  const query = window.matchMedia("(max-width: 720px)");
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

function narrowSnapshot() {
  return window.matchMedia("(max-width: 720px)").matches;
}

function webglOk() {
  try {
    const canvas = document.createElement("canvas");
    return !!(canvas.getContext("webgl2") || canvas.getContext("webgl"));
  } catch {
    return false;
  }
}

class SceneBoundary extends Component<{ children: ReactNode; onFail: () => void }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch() {
    this.props.onFail();
  }
  render() {
    if (this.state.failed) return null;
    return this.props.children;
  }
}

export default function YearRoomCanvas({ theme, projects, hoveredId, onHover, onSelect }: YearRoomCanvasProps) {
  const reducedMotion = useSyncExternalStore(subscribeReduced, reducedSnapshot, () => false);
  const narrow = useSyncExternalStore(subscribeNarrow, narrowSnapshot, () => false);
  const [failed, setFailed] = useState(false);
  const supported = useMemo(() => (typeof window === "undefined" ? true : webglOk()), []);
  const lite = narrow || failed;

  if (!supported || failed) {
    return (
      <div className={styles.fallback} role="img" aria-label={`${theme.label} museum room`}>
        <div className={styles.fallbackRoom} style={{ borderColor: theme.frame, background: theme.wall }}>
          <p>{theme.label}</p>
          <p className={styles.fallbackHint}>Open on a device with WebGL to explore the 3D room.</p>
          <ul className={styles.fallbackList}>
            {projects.map((project) => (
              <li key={project.id}>
                <button type="button" onClick={() => onSelect(project.id)}>
                  {project.title}
                </button>
              </li>
            ))}
          </ul>
        </div>
      </div>
    );
  }

  return (
    <div className={styles.canvasWrap}>
      <SceneBoundary onFail={() => setFailed(true)}>
        <Canvas
          className={styles.canvas}
          dpr={lite ? [1, 1.25] : [1, 1.75]}
          gl={{ antialias: !lite, powerPreference: lite ? "low-power" : "high-performance", alpha: true }}
          shadows={!lite}
          camera={{
            fov: lite ? 42 : 36,
            near: 0.1,
            far: 60,
            position: lite
              ? [ROOM_SIZE * 1.55, ROOM_SIZE * 1.05, ROOM_SIZE * 1.55]
              : [ROOM_SIZE * 1.35, ROOM_SIZE * 0.95, ROOM_SIZE * 1.35],
          }}
          onCreated={({ camera }) => {
            camera.lookAt(ROOM_SIZE * 0.42, 1.4, ROOM_SIZE * 0.42);
          }}
        >
          <RoomScene
            theme={theme}
            projects={projects}
            lite={lite}
            reducedMotion={reducedMotion}
            hoveredId={hoveredId}
            onHover={onHover}
            onSelect={onSelect}
          />
        </Canvas>
      </SceneBoundary>
    </div>
  );
}
