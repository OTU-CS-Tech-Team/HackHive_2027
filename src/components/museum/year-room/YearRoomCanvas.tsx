"use client";

import {
  Component,
  type ReactNode,
  type RefObject,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { Canvas } from "@react-three/fiber";
import type { HackHiveProject } from "@/types/hackhive";
import { fitForViewportSize, isPhoneViewportWidth } from "./cameraFit";
import type { PaintPopConfig } from "./paintingPop";
import { PAINT_POP_VARIANTS } from "./paintingPop";
import RoomScene from "./RoomScene";
import type { YearTheme } from "./themes";
import styles from "./year-room.module.css";

type YearRoomCanvasProps = {
  theme: YearTheme;
  projects: HackHiveProject[];
  hoveredId: string | null;
  onHover: (id: string | null) => void;
  onSelect: (id: string) => void;
  onFocusStart?: () => void;
  paintPop?: PaintPopConfig;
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

/** Size of the WebGL canvas itself (not the full window — navbar shortens it). */
function useCanvasSize(ref: RefObject<HTMLElement | null>) {
  const [size, setSize] = useState({ width: 1280, height: 720 });
  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    const update = () => {
      const width = Math.max(1, node.clientWidth);
      const height = Math.max(1, node.clientHeight);
      setSize({ width, height });
    };
    update();
    const observer = typeof ResizeObserver !== "undefined" ? new ResizeObserver(update) : null;
    observer?.observe(node);
    window.addEventListener("resize", update);
    return () => {
      observer?.disconnect();
      window.removeEventListener("resize", update);
    };
  }, [ref]);
  return size;
}

function useInView(ref: RefObject<HTMLElement | null>) {
  const [visible, setVisible] = useState(true);
  useEffect(() => {
    const node = ref.current;
    if (!node || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting), {
      threshold: 0.05,
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, [ref]);
  return visible;
}

export default function YearRoomCanvas({
  theme,
  projects,
  hoveredId,
  onHover,
  onSelect,
  onFocusStart,
  paintPop = PAINT_POP_VARIANTS.current,
}: YearRoomCanvasProps) {
  const reducedMotion = useSyncExternalStore(subscribeReduced, reducedSnapshot, () => false);
  const narrow = useSyncExternalStore(subscribeNarrow, narrowSnapshot, () => false);
  const [failed, setFailed] = useState(false);
  const supported = useMemo(() => (typeof window === "undefined" ? true : webglOk()), []);
  const lite = narrow || failed;
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const canvasSize = useCanvasSize(wrapRef);
  const fit = useMemo(() => fitForViewportSize(canvasSize), [canvasSize]);
  const phone = isPhoneViewportWidth(canvasSize.width);
  const inView = useInView(wrapRef);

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
    <div className={styles.canvasWrap} ref={wrapRef}>
      <SceneBoundary onFail={() => setFailed(true)}>
        <Canvas
          key={`yr-${theme.year}-fov-${fit.fov}`}
          className={styles.canvas}
          dpr={lite ? [1, 1.25] : [1, 1.6]}
          frameloop="demand"
          gl={{ antialias: !lite, powerPreference: lite ? "low-power" : "high-performance", alpha: true }}
          shadows={false}
          camera={{
            fov: fit.fov,
            position: fit.position,
            near: 0.1,
            far: 200,
          }}
          onCreated={({ gl, invalidate }) => {
            gl.setClearColor(0x000000, 0);
            invalidate();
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
            onFocusStart={onFocusStart}
            minDistance={fit.minDistance}
            maxDistance={fit.maxDistance}
            lookTarget={fit.target}
            cameraPosition={fit.position}
            wideYaw={phone}
            animate={inView && !reducedMotion}
            paintPop={paintPop}
          />
        </Canvas>
      </SceneBoundary>
    </div>
  );
}
