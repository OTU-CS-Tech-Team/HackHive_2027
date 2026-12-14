"use client";

import { useEffect, useMemo, useState } from "react";
import {
  CanvasTexture,
  ClampToEdgeWrapping,
  LinearFilter,
  SRGBColorSpace,
  Texture,
  TextureLoader,
} from "three";
import type { ThreeEvent } from "@react-three/fiber";
import type { HackHiveProject } from "@/types/hackhive";
import type { PaintingSlot } from "./paintingLayout";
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
  canvas.width = landscape ? 768 : 512;
  canvas.height = landscape ? 512 : 640;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  const gradient = ctx.createLinearGradient(0, 0, canvas.width * 0.15, canvas.height);
  gradient.addColorStop(0, theme.wall);
  gradient.addColorStop(0.45, theme.wallAccent);
  gradient.addColorStop(1, "#0a0808");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.strokeStyle = theme.frame;
  ctx.lineWidth = 10;
  ctx.strokeRect(22, 22, canvas.width - 44, canvas.height - 44);
  ctx.strokeStyle = `${theme.frame}99`;
  ctx.lineWidth = 2;
  ctx.strokeRect(36, 36, canvas.width - 72, canvas.height - 72);

  ctx.fillStyle = "#fff6e0";
  ctx.font = `700 ${landscape ? 40 : 44}px Georgia, "Times New Roman", serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const lines = wrapText(ctx, project.title, canvas.width - 110);
  const lineH = landscape ? 48 : 52;
  const startY = canvas.height * 0.48 - ((Math.min(lines.length, 4) - 1) * lineH) / 2;
  lines.slice(0, 4).forEach((line, index) => {
    ctx.shadowColor = "rgba(0,0,0,0.55)";
    ctx.shadowBlur = 8;
    ctx.fillText(line, canvas.width / 2, startY + index * lineH);
  });
  ctx.shadowBlur = 0;
  if (project.year) {
    ctx.fillStyle = theme.frame;
    ctx.font = `600 20px ui-monospace, monospace`;
    ctx.fillText(String(project.year), canvas.width / 2, canvas.height - 56);
  }

  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.minFilter = LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

function applyCover(map: Texture, planeAspect: number) {
  const image = map.image as HTMLImageElement | ImageBitmap | undefined;
  const w = image && "width" in image ? image.width : 0;
  const h = image && "height" in image ? image.height : 0;
  const uv = coverUv(w, h, planeAspect);
  map.wrapS = map.wrapT = ClampToEdgeWrapping;
  map.repeat.set(uv.repeatX, uv.repeatY);
  map.offset.set(uv.offsetX, uv.offsetY);
  map.colorSpace = SRGBColorSpace;
  map.minFilter = LinearFilter;
  map.needsUpdate = true;
}

function useProjectTexture(
  project: HackHiveProject,
  theme: YearTheme,
  landscape: boolean,
  planeAspect: number,
) {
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
              applyCover(map, planeAspect);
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
  }, [candidates, planeAspect]);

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
}: {
  width: number;
  height: number;
  color: string;
  style: YearTheme["frameStyle"];
}) {
  const thick = style === "thin-bronze" ? 0.05 : 0.1;
  const depth = style === "thin-bronze" ? 0.04 : 0.06;
  const outerW = width + thick * 2;
  const outerH = height + thick * 2;
  const ornaments = style !== "thin-bronze";
  const metal = { color, metalness: 0.9, roughness: 0.24 };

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
            <sphereGeometry args={[thick * 0.65, 10, 10]} />
            <meshStandardMaterial {...metal} metalness={0.94} roughness={0.2} />
          </mesh>
        ))}
    </group>
  );
}

type ProjectPaintingProps = {
  slot: PaintingSlot;
  theme: YearTheme;
  hovered: boolean;
  onHover: (id: string | null) => void;
  onSelect: (id: string) => void;
};

function PictureLight({ width, color }: { width: number; color: string }) {
  return (
    <group position={[0, 0, 0.05]}>
      <mesh position={[0, 0, 0]}>
        <boxGeometry args={[Math.min(width * 0.55, 0.55), 0.045, 0.08]} />
        <meshStandardMaterial color={color} metalness={0.85} roughness={0.28} />
      </mesh>
      <mesh position={[0, -0.02, 0.02]} rotation={[0.55, 0, 0]}>
        <planeGeometry args={[Math.min(width * 0.5, 0.48), 0.18]} />
        <meshBasicMaterial color="#ffe7b8" transparent opacity={0.22} toneMapped={false} depthWrite={false} />
      </mesh>
    </group>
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
    canvas.width = 768;
    canvas.height = 160;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.fillStyle = "#1a1510";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = color;
    ctx.lineWidth = 6;
    ctx.strokeRect(10, 10, canvas.width - 20, canvas.height - 20);
    ctx.fillStyle = "#f4ecd8";
    // Large canvas type so plaques stay readable when the phone cube is small on screen.
    ctx.font = '700 64px Georgia, "Times New Roman", serif';
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const label = title.length > 22 ? `${title.slice(0, 21)}…` : title;
    ctx.fillText(label, canvas.width / 2, canvas.height / 2 + 2);
    const map = new CanvasTexture(canvas);
    map.colorSpace = SRGBColorSpace;
    map.minFilter = LinearFilter;
    map.needsUpdate = true;
    return map;
  }, [title, color]);

  useEffect(() => () => texture?.dispose(), [texture]);

  return (
    <mesh position={[0, 0, 0.04]}>
      <planeGeometry args={[Math.min(Math.max(width * 0.95, 0.85), 1.35), 0.28]} />
      <meshBasicMaterial map={texture ?? undefined} color={texture ? "#ffffff" : "#1a1510"} toneMapped={false} />
    </mesh>
  );
}

export default function ProjectPainting({ slot, theme, hovered, onHover, onSelect }: ProjectPaintingProps) {
  const landscape = theme.frameStyle === "ornate-landscape";
  const planeAspect = slot.width / slot.height;
  const texture = useProjectTexture(slot.project, theme, landscape, planeAspect);

  return (
    <group position={slot.position} rotation={slot.rotation}>
      <OrnateFrame width={slot.width} height={slot.height} color={theme.frame} style={theme.frameStyle} />
      {/* Flush canvas sitting just in front of the wall plane. */}
      <mesh
        position={[0, 0, 0.028]}
        onClick={(event: ThreeEvent<MouseEvent>) => {
          event.stopPropagation();
          onSelect(slot.id);
        }}
        onPointerOver={(event) => {
          event.stopPropagation();
          onHover(slot.id);
          document.body.style.cursor = "pointer";
        }}
        onPointerOut={() => {
          onHover(null);
          document.body.style.cursor = "auto";
        }}
      >
        <planeGeometry args={[slot.width * 0.97, slot.height * 0.97]} />
        <meshBasicMaterial
          map={texture ?? undefined}
          color={texture ? "#ffffff" : theme.wallAccent}
          toneMapped={false}
        />
      </mesh>
      <group position={[0, slot.height / 2 + 0.12, 0.02]}>
        <PictureLight width={slot.width} color={theme.metal} />
      </group>
      <group position={[0, -(slot.height / 2 + 0.18), 0.02]}>
        <NamePlaque width={slot.width} title={slot.project.title} color={theme.frame} />
      </group>
      {hovered ? (
        <mesh position={[0, 0, 0.06]}>
          <planeGeometry args={[slot.width + 0.05, slot.height + 0.05]} />
          <meshBasicMaterial color={theme.emissive} transparent opacity={0.16} toneMapped={false} />
        </mesh>
      ) : null}
    </group>
  );
}
