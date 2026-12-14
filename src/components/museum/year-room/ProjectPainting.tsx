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
  ctx.globalAlpha = 0.85;
  ctx.lineWidth = 8;
  ctx.strokeRect(18, 18, canvas.width - 36, canvas.height - 36);
  ctx.globalAlpha = 1;

  ctx.fillStyle = theme.frame;
  ctx.font = `600 ${landscape ? 34 : 38}px Georgia, "Times New Roman", serif`;
  ctx.textAlign = "center";
  const lines = wrapText(ctx, project.title, canvas.width - 100);
  const startY = canvas.height * 0.42 - ((lines.length - 1) * 44) / 2;
  lines.slice(0, 4).forEach((line, index) => {
    ctx.fillText(line, canvas.width / 2, startY + index * 44);
  });

  if (project.award) {
    ctx.fillStyle = "#e8d9b5";
    ctx.font = "22px sans-serif";
    ctx.fillText(project.award, canvas.width / 2, canvas.height * 0.78);
  } else if (project.youtubeId) {
    ctx.fillStyle = "#e8d9b5";
    ctx.font = "20px sans-serif";
    ctx.fillText("Demo available", canvas.width / 2, canvas.height * 0.78);
  }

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

  const thumbnail = project.thumbnail;
  const [remote, setRemote] = useState<Texture | null>(null);
  const shownRemote = thumbnail ? remote : null;

  useEffect(() => {
    if (!thumbnail) return;
    let active = true;
    let loaded: Texture | null = null;
    const loader = new TextureLoader();
    loader.load(
      thumbnail,
      (map) => {
        if (!active) {
          map.dispose();
          return;
        }
        map.colorSpace = SRGBColorSpace;
        map.minFilter = LinearFilter;
        loaded = map;
        setRemote(map);
      },
      undefined,
      () => {
        /* keep title-card fallback */
      },
    );
    return () => {
      active = false;
      loaded?.dispose();
    };
  }, [thumbnail]);

  return shownRemote ?? fallback;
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
  const thick = style === "thin-bronze" ? 0.05 : 0.12;
  const depth = style === "thin-bronze" ? 0.06 : 0.1;
  const outerW = width + thick * 2;
  const outerH = height + thick * 2;
  const ornaments = style !== "thin-bronze";

  return (
    <group position={[0, 0, -0.02]}>
      <mesh>
        <boxGeometry args={[outerW, outerH, depth]} />
        <meshStandardMaterial color={color} metalness={0.85} roughness={0.28} />
      </mesh>
      <mesh position={[0, 0, depth * 0.35]}>
        <boxGeometry args={[width + 0.02, height + 0.02, depth * 0.4]} />
        <meshStandardMaterial color="#2a2110" metalness={0.4} roughness={0.5} />
      </mesh>
      {ornaments && (
        <>
          {[
            [-outerW / 2, outerH / 2],
            [outerW / 2, outerH / 2],
            [-outerW / 2, -outerH / 2],
            [outerW / 2, -outerH / 2],
          ].map(([x, y], i) => (
            <mesh key={i} position={[x, y, 0]}>
              <sphereGeometry args={[thick * 0.85, 10, 10]} />
              <meshStandardMaterial color={color} metalness={0.9} roughness={0.25} />
            </mesh>
          ))}
          <mesh position={[0, outerH / 2 + 0.05, 0]}>
            <boxGeometry args={[outerW * 0.35, thick * 0.9, depth]} />
            <meshStandardMaterial color={color} metalness={0.9} roughness={0.25} />
          </mesh>
        </>
      )}
      {style === "thin-bronze" && (
        <>
          <mesh position={[-outerW / 2, 0, 0]}>
            <boxGeometry args={[0.03, outerH * 0.2, depth * 1.2]} />
            <meshStandardMaterial color={color} metalness={0.9} roughness={0.25} />
          </mesh>
          <mesh position={[outerW / 2, 0, 0]}>
            <boxGeometry args={[0.03, outerH * 0.2, depth * 1.2]} />
            <meshStandardMaterial color={color} metalness={0.9} roughness={0.25} />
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

  const handleClick = (event: ThreeEvent<MouseEvent>) => {
    event.stopPropagation();
    onSelect(slot.id);
  };

  return (
    <group position={slot.position} rotation={slot.rotation}>
      <OrnateFrame width={slot.width} height={slot.height} color={theme.frame} style={theme.frameStyle} />
      <mesh
        position={[0, 0, 0.04]}
        onClick={handleClick}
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
        <planeGeometry args={[slot.width, slot.height]} />
        <meshStandardMaterial
          map={texture ?? undefined}
          color={texture ? "#ffffff" : theme.wallAccent}
          emissive={hovered ? theme.emissive : "#000000"}
          emissiveIntensity={hovered ? 0.22 : 0}
          roughness={0.55}
        />
      </mesh>
    </group>
  );
}
