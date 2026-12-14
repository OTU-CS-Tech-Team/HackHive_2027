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
import { Canvas, useThree } from "@react-three/fiber";
import type { HackHiveProject } from "@/types/hackhive";
import { computeViewportCameraFit, type CameraFit } from "./cameraFit";
import RoomScene from "./RoomScene";
import type { YearTheme } from "./themes";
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

/** Aspect of the WebGL canvas itself (not the full window — navbar shortens it). */
function useCanvasAspect(ref: RefObject<HTMLElement | null>) {
  const [aspect, setAspect] = useState(16 / 9);
  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    const update = () => {
      const w = Math.max(1, node.clientWidth);
      const h = Math.max(1, node.clientHeight);
      setAspect(Math.max(0.4, w / h));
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
  return aspect;
}

function CameraFraming({ fit }: { fit: CameraFit }) {
  const { camera, invalidate } = useThree();
  useEffect(() => {
    camera.position.set(...fit.position);
    camera.fov = fit.fov;
    camera.updateProjectionMatrix();
    camera.lookAt(...fit.target);
    invalidate();
  }, [fit, camera, invalidate]);
  return null;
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

export default function YearRoomCanvas({ theme, projects, hoveredId, onHover, onSelect }: YearRoomCanvasProps) {
  const reducedMotion = useSyncExternalStore(subscribeReduced, reducedSnapshot, () => false);
  const narrow = useSyncExternalStore(subscribeNarrow, narrowSnapshot, () => false);
  const [failed, setFailed] = useState(false);
  const supported = useMemo(() => (typeof window === "undefined" ? true : webglOk()), []);
  const lite = narrow || failed;
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const aspect = useCanvasAspect(wrapRef);
  const fit = useMemo(() => computeViewportCameraFit(aspect), [aspect]);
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
          className={styles.canvas}
          dpr={lite ? [1, 1.25] : [1, 1.6]}
          frameloop="demand"
          gl={{ antialias: !lite, powerPreference: lite ? "low-power" : "high-performance", alpha: true }}
          shadows={false}
          camera={{
            fov: fit.fov,
            near: 0.1,
            far: 200,
          }}
          onCreated={({ camera, gl, invalidate }) => {
            gl.setClearColor(0x000000, 0);
            // Pose is owned by CameraFraming + OrbitRig — avoid fighting Canvas camera props.
            camera.position.set(...fit.position);
            camera.fov = fit.fov;
            camera.updateProjectionMatrix();
            camera.lookAt(...fit.target);
            invalidate();
          }}
        >
          <CameraFraming fit={fit} />
          <RoomScene
            theme={theme}
            projects={projects}
            lite={lite}
            reducedMotion={reducedMotion}
            hoveredId={hoveredId}
            onHover={onHover}
            onSelect={onSelect}
            minDistance={fit.minDistance}
            maxDistance={fit.maxDistance}
            lookTarget={fit.target}
            cameraPosition={fit.position}
            wideYaw={aspect < 0.85}
            animate={inView && !reducedMotion}
          />
        </Canvas>
      </SceneBoundary>
    </div>
  );
}
