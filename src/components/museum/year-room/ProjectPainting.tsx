"use client";

import { useEffect, useMemo, useState } from "react";
import {
  CanvasTexture,
  LinearFilter,
  SRGBColorSpace,
  Texture,
  TextureLoader,
} from "three";
import type { ThreeEvent } from "@react-three/fiber";
import type { HackHiveProject } from "@/types/hackhive";
import type { PaintingSlot } from "./paintingLayout";
import type { YearTheme } from "./themes";

function posterUrl(project: HackHiveProject) {
  if (project.thumbnail) return project.thumbnail;
  if (project.youtubeId) {
    // Prefer local copies; fall back to same-origin proxy (avoids YouTube CDN CORS).
    return `/museum/thumbs/${project.youtubeId}.jpg`;
  }
  return null;
}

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

function useProjectTexture(project: HackHiveProject, theme: YearTheme, landscape: boolean) {
  const fallback = useMemo(() => {
    if (typeof document === "undefined") return null;
    return titleCard(project, theme, landscape);
  }, [project, theme, landscape]);

  const url = posterUrl(project);
  const [remote, setRemote] = useState<Texture | null>(null);

  useEffect(() => {
    if (!url) return;
    let active = true;
    let loaded: Texture | null = null;
    const loader = new TextureLoader();
    loader.setCrossOrigin("anonymous");
    const candidates = [url];
    if (project.youtubeId && url.startsWith("/museum/thumbs/")) {
      candidates.push(`/api/museum-thumb/${project.youtubeId}`);
    }
    const tryLoad = (index: number) => {
      if (index >= candidates.length || !active) return;
      loader.load(
        candidates[index],
        (map) => {
          if (!active) {
            map.dispose();
            return;
          }
          const image = map.image as HTMLImageElement | ImageBitmap | undefined;
          const w = image && "width" in image ? image.width : 0;
          const h = image && "height" in image ? image.height : 0;
          // Reject YouTube grey/error stubs so the painted title card shows instead.
          if (w < 120 || h < 90) {
            map.dispose();
            tryLoad(index + 1);
            return;
          }
          map.colorSpace = SRGBColorSpace;
          map.minFilter = LinearFilter;
          loaded = map;
          setRemote(map);
        },
        undefined,
        () => tryLoad(index + 1),
      );
    };
    tryLoad(0);
    return () => {
      active = false;
      loaded?.dispose();
    };
  }, [url, project.youtubeId]);

  return remote ?? fallback;
}

/** Hollow ornate border so the canvas plane is never occluded by a solid back plate. */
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
  const thick = style === "thin-bronze" ? 0.06 : 0.13;
  const depth = style === "thin-bronze" ? 0.07 : 0.11;
  const outerW = width + thick * 2;
  const outerH = height + thick * 2;
  const ornaments = style !== "thin-bronze";
  const metal = { color, metalness: 0.9, roughness: 0.24 };

  return (
    <group position={[0, 0, 0]}>
      {/* Four rails — leave the center open for the painting. */}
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
      {/* Inner mat lip */}
      <mesh position={[0, 0, -depth * 0.15]}>
        <boxGeometry args={[width + 0.03, height + 0.03, depth * 0.35]} />
        <meshStandardMaterial color="#1a140c" metalness={0.35} roughness={0.55} />
      </mesh>
      {ornaments &&
        [
          [-outerW / 2, outerH / 2],
          [outerW / 2, outerH / 2],
          [-outerW / 2, -outerH / 2],
          [outerW / 2, -outerH / 2],
          [0, outerH / 2],
          [0, -outerH / 2],
        ].map(([x, y], i) => (
          <mesh key={i} position={[x, y, depth * 0.15]}>
            <sphereGeometry args={[i < 4 ? thick * 0.7 : thick * 0.45, 10, 10]} />
            <meshStandardMaterial {...metal} metalness={0.94} roughness={0.2} />
          </mesh>
        ))}
      {ornaments && (
        <mesh position={[0, outerH / 2 + thick * 0.35, 0]}>
          <boxGeometry args={[outerW * 0.32, thick * 0.7, depth]} />
          <meshStandardMaterial {...metal} />
        </mesh>
      )}
      {style === "thin-bronze" && (
        <>
          <mesh position={[-outerW / 2, 0, depth * 0.2]}>
            <boxGeometry args={[0.035, outerH * 0.18, depth * 1.1]} />
            <meshStandardMaterial {...metal} />
          </mesh>
          <mesh position={[outerW / 2, 0, depth * 0.2]}>
            <boxGeometry args={[0.035, outerH * 0.18, depth * 1.1]} />
            <meshStandardMaterial {...metal} />
          </mesh>
        </>
      )}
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
  const texture = useProjectTexture(slot.project, theme, landscape);

  return (
    <group position={slot.position} rotation={slot.rotation}>
      <OrnateFrame width={slot.width} height={slot.height} color={theme.frame} style={theme.frameStyle} />
      {/* Canvas sits clearly in front of the hollow frame. */}
      <mesh
        position={[0, 0, 0.08]}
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
        <planeGeometry args={[slot.width * 0.96, slot.height * 0.96]} />
        <meshBasicMaterial
          map={texture ?? undefined}
          color={texture ? "#ffffff" : theme.wallAccent}
          toneMapped={false}
        />
      </mesh>
      {hovered ? (
        <mesh position={[0, 0, 0.09]}>
          <planeGeometry args={[slot.width + 0.08, slot.height + 0.08]} />
          <meshBasicMaterial color={theme.emissive} transparent opacity={0.2} toneMapped={false} />
        </mesh>
      ) : null}
    </group>
  );
}
