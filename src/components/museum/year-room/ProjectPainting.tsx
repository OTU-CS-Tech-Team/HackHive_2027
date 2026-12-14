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

  const gradient = ctx.createLinearGradient(0, 0, canvas.width * 0.2, canvas.height);
  gradient.addColorStop(0, theme.wall);
  gradient.addColorStop(0.55, theme.wallAccent);
  gradient.addColorStop(1, "#090909");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.strokeStyle = theme.frame;
  ctx.lineWidth = 8;
  ctx.strokeRect(18, 18, canvas.width - 36, canvas.height - 36);
  ctx.fillStyle = theme.frame;
  ctx.font = `600 ${landscape ? 34 : 38}px Georgia, "Times New Roman", serif`;
  ctx.textAlign = "center";
  const lines = wrapText(ctx, project.title, canvas.width - 100);
  const startY = canvas.height * 0.42 - ((lines.length - 1) * 44) / 2;
  lines.slice(0, 4).forEach((line, index) => ctx.fillText(line, canvas.width / 2, startY + index * 44));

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
  const thick = style === "thin-bronze" ? 0.055 : 0.12;
  const depth = style === "thin-bronze" ? 0.06 : 0.1;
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

export default function ProjectPainting({ slot, theme, hovered, onHover, onSelect }: ProjectPaintingProps) {
  const landscape = theme.frameStyle === "ornate-landscape";
  const planeAspect = slot.width / slot.height;
  const texture = useProjectTexture(slot.project, theme, landscape, planeAspect);

  return (
    <group position={slot.position} rotation={slot.rotation}>
      <OrnateFrame width={slot.width} height={slot.height} color={theme.frame} style={theme.frameStyle} />
      <mesh
        position={[0, 0, 0.07]}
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
        <planeGeometry args={[slot.width * 0.98, slot.height * 0.98]} />
        <meshBasicMaterial
          map={texture ?? undefined}
          color={texture ? "#ffffff" : theme.wallAccent}
          toneMapped={false}
        />
      </mesh>
      {hovered ? (
        <mesh position={[0, 0, 0.08]}>
          <planeGeometry args={[slot.width + 0.06, slot.height + 0.06]} />
          <meshBasicMaterial color={theme.emissive} transparent opacity={0.18} toneMapped={false} />
        </mesh>
      ) : null}
    </group>
  );
}
