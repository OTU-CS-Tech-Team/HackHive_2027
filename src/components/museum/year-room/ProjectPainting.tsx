"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import {
  CanvasTexture,
  ClampToEdgeWrapping,
  Color,
  LinearFilter,
  LinearMipmapLinearFilter,
  SRGBColorSpace,
  Texture,
  TextureLoader,
} from "three";
import type { Group } from "three";
import type { ThreeEvent } from "@react-three/fiber";
import type { HackHiveProject } from "@/types/hackhive";
import type { PaintingSlot } from "./paintingLayout";
import type { PaintPopConfig } from "./paintingPop";
import { PAINT_POP_VARIANTS } from "./paintingPop";
import { coverUv, isStubPoster, isStubPosterBytes, posterCandidates } from "./poster";
import type { YearTheme } from "./themes";

function wrapText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number) {
  const words = text.split(" ");
  const lines: string[] = [];
  let line = "";
  for (const word of words) {
    const next = line ? `${line} ${word}` : word;
    if (ctx.measureText(next).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else {
      line = next;
    }
  }
  if (line) lines.push(line);
  return lines;
}

function titleCard(project: HackHiveProject, theme: YearTheme, landscape: boolean) {
  const canvas = document.createElement("canvas");
  canvas.width = landscape ? 1024 : 768;
  canvas.height = landscape ? 700 : 960;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  const gradient = ctx.createLinearGradient(0, 0, canvas.width * 0.15, canvas.height);
  gradient.addColorStop(0, theme.wall);
  gradient.addColorStop(0.45, theme.wallAccent);
  gradient.addColorStop(1, "#0a0808");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.strokeStyle = theme.frame;
  ctx.lineWidth = 12;
  ctx.strokeRect(28, 28, canvas.width - 56, canvas.height - 56);
  ctx.strokeStyle = `${theme.frame}99`;
  ctx.lineWidth = 2;
  ctx.strokeRect(44, 44, canvas.width - 88, canvas.height - 88);

  ctx.fillStyle = "#fff6e0";
  ctx.font = `700 ${landscape ? 48 : 52}px Georgia, "Times New Roman", serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const lines = wrapText(ctx, project.title, canvas.width - 130);
  const lineH = landscape ? 56 : 60;
  const startY = canvas.height * 0.48 - ((Math.min(lines.length, 4) - 1) * lineH) / 2;
  lines.slice(0, 4).forEach((line, index) => {
    ctx.shadowColor = "rgba(0,0,0,0.55)";
    ctx.shadowBlur = 8;
    ctx.fillText(line, canvas.width / 2, startY + index * lineH);
  });
  ctx.shadowBlur = 0;
  if (project.year) {
    ctx.fillStyle = theme.frame;
    ctx.font = `600 24px ui-monospace, monospace`;
    ctx.fillText(String(project.year), canvas.width / 2, canvas.height - 64);
  }

  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.magFilter = LinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}

function applyCover(map: Texture, planeAspect: number, anisotropy: number) {
  const image = map.image as HTMLImageElement | ImageBitmap | undefined;
  const w = image && "width" in image ? image.width : 0;
  const h = image && "height" in image ? image.height : 0;
  const uv = coverUv(w, h, planeAspect);
  map.wrapS = map.wrapT = ClampToEdgeWrapping;
  map.repeat.set(uv.repeatX, uv.repeatY);
  map.offset.set(uv.offsetX, uv.offsetY);
  map.colorSpace = SRGBColorSpace;
  map.minFilter = LinearMipmapLinearFilter;
  map.magFilter = LinearFilter;
  map.generateMipmaps = true;
  map.anisotropy = Math.max(1, anisotropy);
  map.needsUpdate = true;
}

function useProjectTexture(
  project: HackHiveProject,
  theme: YearTheme,
  landscape: boolean,
  planeAspect: number,
) {
  const { gl } = useThree();
  const anisotropy = Math.min(8, gl.capabilities.getMaxAnisotropy?.() ?? 4);

  const fallback = useMemo(() => {
    if (typeof document === "undefined") return null;
    return titleCard(project, theme, landscape);
  }, [project, theme, landscape]);

  const [remote, setRemote] = useState<Texture | null>(null);
  const candidates = useMemo(() => posterCandidates(project), [project]);

  useEffect(() => {
    if (!candidates.length) return;
    let active = true;
    let loaded: Texture | null = null;
    const loader = new TextureLoader();
    loader.setCrossOrigin("anonymous");
    const tryLoad = (index: number) => {
      if (index >= candidates.length || !active) return;
      const url = candidates[index];
      void fetch(url, { mode: "cors" })
        .then(async (response) => {
          if (!active) return;
          if (!response.ok) {
            tryLoad(index + 1);
            return;
          }
          const buffer = await response.arrayBuffer();
          if (isStubPosterBytes(buffer.byteLength)) {
            tryLoad(index + 1);
            return;
          }
          const blobUrl = URL.createObjectURL(new Blob([buffer]));
          loader.load(
            blobUrl,
            (map) => {
              URL.revokeObjectURL(blobUrl);
              if (!active) {
                map.dispose();
                return;
              }
              const image = map.image as HTMLImageElement | ImageBitmap | undefined;
              const w = image && "width" in image ? image.width : 0;
              const h = image && "height" in image ? image.height : 0;
              let sample: { data: Uint8ClampedArray; width: number; height: number } | undefined;
              if (typeof document !== "undefined" && image && w > 0 && h > 0) {
                try {
                  const canvas = document.createElement("canvas");
                  canvas.width = 48;
                  canvas.height = 36;
                  const ctx = canvas.getContext("2d", { willReadFrequently: true });
                  if (ctx) {
                    ctx.drawImage(image as CanvasImageSource, 0, 0, 48, 36);
                    sample = { data: ctx.getImageData(0, 0, 48, 36).data, width: 48, height: 36 };
                  }
                } catch {
                  sample = undefined;
                }
              }
              if (isStubPoster({ width: w, height: h }, sample)) {
                map.dispose();
                tryLoad(index + 1);
                return;
              }
              applyCover(map, planeAspect, anisotropy);
              loaded = map;
              setRemote(map);
            },
            undefined,
            () => {
              URL.revokeObjectURL(blobUrl);
              tryLoad(index + 1);
            },
          );
        })
        .catch(() => tryLoad(index + 1));
    };
    tryLoad(0);
    return () => {
      active = false;
      loaded?.dispose();
      setRemote(null);
    };
  }, [candidates, planeAspect, anisotropy]);

  useEffect(() => {
    return () => {
      fallback?.dispose();
    };
  }, [fallback]);

  return remote ?? fallback;
}

function OrnateFrame({
  width,
  height,
  color,
  style,
  glow,
  pop,
}: {
  width: number;
  height: number;
  color: string;
  style: YearTheme["frameStyle"];
  glow: boolean;
  pop: PaintPopConfig;
}) {
  // Thick year-styled frames — thin-bronze stays lighter for 2026.
  const thick = style === "thin-bronze" ? 0.07 : 0.12;
  const depth = style === "thin-bronze" ? 0.05 : 0.07;
  const outerW = width + thick * 2;
  const outerH = height + thick * 2;
  const ornaments = style !== "thin-bronze";
  const idleEmissive = pop.frameIdleEmissive;
  const metal = {
    color,
    metalness: pop.frameMetalness,
    roughness: glow ? Math.min(0.12, pop.frameRoughness) : pop.frameRoughness,
    emissive: glow || idleEmissive > 0 ? color : "#000000",
    emissiveIntensity: glow ? 0.7 : idleEmissive,
  };

  return (
    <group>
      <mesh position={[0, outerH / 2 - thick / 2, 0]}>
        <boxGeometry args={[outerW, thick, depth]} />
        <meshStandardMaterial {...metal} />
      </mesh>
      <mesh position={[0, -(outerH / 2 - thick / 2), 0]}>
        <boxGeometry args={[outerW, thick, depth]} />
        <meshStandardMaterial {...metal} />
      </mesh>
      <mesh position={[-(outerW / 2 - thick / 2), 0, 0]}>
        <boxGeometry args={[thick, height, depth]} />
        <meshStandardMaterial {...metal} />
      </mesh>
      <mesh position={[outerW / 2 - thick / 2, 0, 0]}>
        <boxGeometry args={[thick, height, depth]} />
        <meshStandardMaterial {...metal} />
      </mesh>
      {ornaments &&
        [
          [-outerW / 2, outerH / 2],
          [outerW / 2, outerH / 2],
          [-outerW / 2, -outerH / 2],
          [outerW / 2, -outerH / 2],
        ].map(([x, y], i) => (
          <mesh key={i} position={[x, y, depth * 0.15]}>
            <sphereGeometry args={[thick * 0.55, 10, 10]} />
            <meshStandardMaterial {...metal} metalness={0.94} roughness={0.18} />
          </mesh>
        ))}
    </group>
  );
}

/** Light mat / passe-partout between frame and artwork. */
function MatBorder({
  width,
  height,
  mat,
  color,
}: {
  width: number;
  height: number;
  mat: number;
  color: string;
}) {
  const depth = 0.025;
  const outerW = width;
  const outerH = height;
  const innerW = width - mat * 2;
  const innerH = height - mat * 2;
  return (
    <group position={[0, 0, 0.018]}>
      {/* Four mat strips so the center stays open for the canvas. */}
      <mesh position={[0, (outerH + innerH) / 4, 0]}>
        <boxGeometry args={[outerW, (outerH - innerH) / 2, depth]} />
        <meshStandardMaterial color={color} roughness={0.92} metalness={0} />
      </mesh>
      <mesh position={[0, -(outerH + innerH) / 4, 0]}>
        <boxGeometry args={[outerW, (outerH - innerH) / 2, depth]} />
        <meshStandardMaterial color={color} roughness={0.92} metalness={0} />
      </mesh>
      <mesh position={[-(outerW + innerW) / 4, 0, 0]}>
        <boxGeometry args={[(outerW - innerW) / 2, innerH, depth]} />
        <meshStandardMaterial color={color} roughness={0.92} metalness={0} />
      </mesh>
      <mesh position={[(outerW + innerW) / 4, 0, 0]}>
        <boxGeometry args={[(outerW - innerW) / 2, innerH, depth]} />
        <meshStandardMaterial color={color} roughness={0.92} metalness={0} />
      </mesh>
    </group>
  );
}

type ProjectPaintingProps = {
  slot: PaintingSlot;
  theme: YearTheme;
  hovered: boolean;
  onHover: (id: string | null) => void;
  onSelect: (id: string) => void;
  paintPop?: PaintPopConfig;
};

function PictureLight({
  width,
  height,
  color,
  pop,
}: {
  width: number;
  height: number;
  color: string;
  pop: PaintPopConfig;
}) {
  const barW = Math.min(width * 0.62, 0.72);
  // Keep the wash inside the frame — not spilling onto empty wall above.
  const poolW = width * 0.88;
  const poolH = height * 0.86;
  const lampBoost = pop.lightPoolOpacity > 0.3 ? 0.95 : 0.55;
  return (
    <group>
      {/* Fixture body */}
      <mesh position={[0, 0, 0.04]}>
        <boxGeometry args={[barW, 0.05, 0.09]} />
        <meshStandardMaterial color={color} metalness={0.88} roughness={0.26} />
      </mesh>
      <mesh position={[0, -0.015, 0.06]} rotation={[0.65, 0, 0]}>
        <boxGeometry args={[barW * 0.92, 0.02, 0.04]} />
        <meshStandardMaterial
          color="#fff4d4"
          emissive="#ffe7b0"
          emissiveIntensity={lampBoost}
          roughness={0.4}
        />
      </mesh>
      {/* Soft fake light pool washing down the painting (unlit, no real lights). */}
      <mesh position={[0, -poolH * 0.55, 0.058]} renderOrder={2}>
        <planeGeometry args={[poolW, poolH]} />
        <meshBasicMaterial
          color="#ffe9c0"
          transparent
          opacity={pop.lightPoolOpacity}
          toneMapped={false}
          depthWrite={false}
        />
      </mesh>
      <mesh position={[0, -poolH * 0.28, 0.059]} renderOrder={2}>
        <planeGeometry args={[poolW * 0.7, poolH * 0.4]} />
        <meshBasicMaterial
          color="#fff6e0"
          transparent
          opacity={pop.lightHotOpacity}
          toneMapped={false}
          depthWrite={false}
        />
      </mesh>
    </group>
  );
}

/** Soft light bloom on the wall behind the frame — keeps the painting the hero. */
function WallHalo({
  width,
  height,
  color,
  scale,
  opacity,
}: {
  width: number;
  height: number;
  color: string;
  scale: number;
  opacity: number;
}) {
  return (
    <mesh position={[0, 0, -0.04]} renderOrder={0}>
      <planeGeometry args={[width * scale, height * scale]} />
      <meshBasicMaterial
        color={color}
        transparent
        opacity={opacity}
        toneMapped={false}
        depthWrite={false}
      />
    </mesh>
  );
}

function NamePlaque({
  width,
  title,
  color,
}: {
  width: number;
  title: string;
  color: string;
}) {
  const texture = useMemo(() => {
    if (typeof document === "undefined") return null;
    const canvas = document.createElement("canvas");
    canvas.width = 1024;
    canvas.height = 260;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.fillStyle = "#16120e";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = color;
    ctx.lineWidth = 8;
    ctx.strokeRect(12, 12, canvas.width - 24, canvas.height - 24);
    ctx.fillStyle = "#f7efd8";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const maxWidth = canvas.width - 72;
    // Shrink until the title fits on one line, or wrap to two lines.
    // Desktop reads these at a distance; keep the base size a bit larger.
    let fontSize = 92;
    let lines: string[] = [title];
    while (fontSize >= 50) {
      ctx.font = `700 ${fontSize}px Georgia, "Times New Roman", serif`;
      if (ctx.measureText(title).width <= maxWidth) {
        lines = [title];
        break;
      }
      const words = title.split(/\s+/);
      if (words.length > 1) {
        let best: string[] | null = null;
        for (let i = 1; i < words.length; i++) {
          const a = words.slice(0, i).join(" ");
          const b = words.slice(i).join(" ");
          if (ctx.measureText(a).width <= maxWidth && ctx.measureText(b).width <= maxWidth) {
            best = [a, b];
            break;
          }
        }
        if (best) {
          lines = best;
          break;
        }
      }
      fontSize -= 4;
    }
    ctx.font = `700 ${fontSize}px Georgia, "Times New Roman", serif`;
    const lineH = fontSize * 1.15;
    const startY = canvas.height / 2 - ((lines.length - 1) * lineH) / 2;
    lines.forEach((line, index) => {
      ctx.fillText(line, canvas.width / 2, startY + index * lineH);
    });
    const map = new CanvasTexture(canvas);
    map.colorSpace = SRGBColorSpace;
    map.minFilter = LinearFilter;
    map.magFilter = LinearFilter;
    map.needsUpdate = true;
    return map;
  }, [title, color]);

  useEffect(() => () => texture?.dispose(), [texture]);

  const plaqueW = Math.min(Math.max(width * 0.92, 1.05), 1.7);
  const plaqueH = 0.38;

  return (
    <mesh position={[0, 0, 0.04]}>
      <planeGeometry args={[plaqueW, plaqueH]} />
      <meshBasicMaterial map={texture ?? undefined} color={texture ? "#ffffff" : "#1a1510"} toneMapped={false} />
    </mesh>
  );
}

export default function ProjectPainting({
  slot,
  theme,
  hovered,
  onHover,
  onSelect,
  paintPop = PAINT_POP_VARIANTS.current,
}: ProjectPaintingProps) {
  const landscape = theme.frameStyle === "ornate-landscape";
  const mat = paintPop.matWidth;
  const canvasW = Math.max(0.2, slot.width - mat * 2);
  const canvasH = Math.max(0.2, slot.height - mat * 2);
  const planeAspect = canvasW / canvasH;
  const texture = useProjectTexture(slot.project, theme, landscape, planeAspect);
  const { invalidate } = useThree();
  const root = useRef<Group>(null);
  const scaleRef = useRef(1);
  const artworkColor = useMemo(
    () => (texture ? new Color(paintPop.artworkBright, paintPop.artworkBright, paintPop.artworkBright) : null),
    [texture, paintPop.artworkBright],
  );

  useFrame((_, delta) => {
    if (!root.current) return;
    const target = hovered ? 1.09 : 1;
    const next = scaleRef.current + (target - scaleRef.current) * Math.min(1, delta * 10);
    if (Math.abs(next - scaleRef.current) > 0.0005) {
      scaleRef.current = next;
      root.current.scale.setScalar(next);
      invalidate();
    } else if (scaleRef.current !== target) {
      scaleRef.current = target;
      root.current.scale.setScalar(target);
      invalidate();
    }
  });

  useEffect(() => {
    invalidate();
  }, [hovered, invalidate]);

  return (
    <group position={slot.position} rotation={slot.rotation}>
      <group ref={root}>
        {paintPop.wallHalo ? (
          <WallHalo
            width={slot.width}
            height={slot.height}
            color={theme.emissive}
            scale={paintPop.haloScale}
            opacity={paintPop.haloOpacity}
          />
        ) : null}
        <OrnateFrame
          width={slot.width}
          height={slot.height}
          color={theme.frame}
          style={theme.frameStyle}
          glow={hovered}
          pop={paintPop}
        />
        <MatBorder
          width={slot.width}
          height={slot.height}
          mat={mat}
          color={paintPop.matColor}
        />
        <mesh
          position={[0, 0, 0.032]}
          onClick={(event: ThreeEvent<MouseEvent>) => {
            event.stopPropagation();
            onSelect(slot.id);
          }}
          onPointerOver={(event) => {
            event.stopPropagation();
            onHover(slot.id);
            document.body.style.cursor = "pointer";
            invalidate();
          }}
          onPointerOut={() => {
            onHover(null);
            document.body.style.cursor = "auto";
            invalidate();
          }}
        >
          <planeGeometry args={[canvasW, canvasH]} />
          <meshBasicMaterial
            map={texture ?? undefined}
            color={artworkColor ?? theme.wallAccent}
            toneMapped={false}
          />
        </mesh>
        <group position={[0, slot.height / 2 + 0.1, 0.02]}>
          <PictureLight width={slot.width} height={slot.height} color={theme.metal} pop={paintPop} />
        </group>
        <group position={[0, -(slot.height / 2 + 0.22), 0.02]}>
          <NamePlaque width={slot.width} title={slot.project.title} color={theme.frame} />
        </group>
        {hovered ? (
          <>
            <mesh position={[0, 0, 0.07]} renderOrder={3}>
              <planeGeometry args={[slot.width + 0.14, slot.height + 0.14]} />
              <meshBasicMaterial
                color={theme.emissive}
                transparent
                opacity={0.28}
                toneMapped={false}
                depthWrite={false}
              />
            </mesh>
            <mesh position={[0, 0, 0.075]} renderOrder={4}>
              <planeGeometry args={[slot.width + 0.28, slot.height + 0.28]} />
              <meshBasicMaterial
                color={theme.frame}
                transparent
                opacity={0.14}
                toneMapped={false}
                depthWrite={false}
              />
            </mesh>
          </>
        ) : null}
      </group>
    </group>
  );
}
