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
  if (project.youtubeId) return `https://img.youtube.com/vi/${project.youtubeId}/hqdefault.jpg`;
  return null;
}

function titleCard(project: HackHiveProject, theme: YearTheme) {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 640;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  const gradient = ctx.createLinearGradient(0, 0, 0, canvas.height);
  gradient.addColorStop(0, theme.wallAccent);
  gradient.addColorStop(1, "#0a0a0a");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.strokeStyle = theme.frame;
  ctx.lineWidth = 10;
  ctx.strokeRect(24, 24, canvas.width - 48, canvas.height - 48);
  ctx.fillStyle = theme.frame;
  ctx.font = "600 36px Georgia, serif";
  ctx.textAlign = "center";
  const words = project.title.split(" ");
  let line = "";
  let y = canvas.height / 2 - 40;
  for (const word of words) {
    const next = line ? `${line} ${word}` : word;
    if (ctx.measureText(next).width > canvas.width - 100) {
      ctx.fillText(line, canvas.width / 2, y);
      line = word;
      y += 48;
    } else {
      line = next;
    }
  }
  if (line) ctx.fillText(line, canvas.width / 2, y);
  if (project.award) {
    ctx.fillStyle = "#e8d9b5";
    ctx.font = "20px sans-serif";
    ctx.fillText(project.award, canvas.width / 2, y + 64);
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.minFilter = LinearFilter;
  return texture;
}

function useProjectTexture(project: HackHiveProject, theme: YearTheme) {
  const [texture, setTexture] = useState<Texture | null>(null);

  useEffect(() => {
    let active = true;
    let loaded: Texture | null = null;
    const fallback = () => {
      const card = titleCard(project, theme);
      if (active && card) setTexture(card);
    };
    const url = posterUrl(project);
    if (!url) {
      fallback();
      return () => {
        active = false;
      };
    }
    const loader = new TextureLoader();
    loader.setCrossOrigin("anonymous");
    loader.load(
      url,
      (map) => {
        if (!active) {
          map.dispose();
          return;
        }
        map.colorSpace = SRGBColorSpace;
        map.minFilter = LinearFilter;
        loaded = map;
        setTexture(map);
      },
      undefined,
      () => fallback(),
    );
    return () => {
      active = false;
      loaded?.dispose();
    };
  }, [project, theme]);

  return texture;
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
      {/* Inner reveal */}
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
  const texture = useProjectTexture(slot.project, theme);
  const matColor = useMemo(() => (hovered ? "#ffffff" : "#f2f2f2"), [hovered]);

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
          color={texture ? matColor : theme.wallAccent}
          emissive={hovered ? theme.emissive : "#000000"}
          emissiveIntensity={hovered ? 0.25 : 0}
          roughness={0.55}
        />
      </mesh>
      {hovered && (
        <mesh position={[0, -slot.height / 2 - 0.18, 0.05]}>
          <planeGeometry args={[Math.min(slot.width * 1.15, 1.8), 0.22]} />
          <meshBasicMaterial color="#0a0a0a" transparent opacity={0.82} />
        </mesh>
      )}
    </group>
  );
}
