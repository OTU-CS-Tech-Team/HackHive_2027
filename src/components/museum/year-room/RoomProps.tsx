"use client";

import { type ReactNode, Suspense } from "react";
import PropModel, { PROP } from "./PropModel";
import { WALL_PROP_PLACEMENTS } from "./wallOccupancy";
import { ROOM_SIZE, WALL_HEIGHT, type YearTheme } from "./themes";

/** Slim marble pedestal with a gold collar — not an oversized black block. */
function Pedestal({
  height = 0.95,
  width = 0.55,
  marble = "#e8e2d6",
  collar = "#c9a227",
}: {
  height?: number;
  width?: number;
  marble?: string;
  collar?: string;
}) {
  return (
    <group>
      <mesh position={[0, height * 0.12, 0]}>
        <boxGeometry args={[width * 1.15, height * 0.12, width * 1.15]} />
        <meshStandardMaterial color={marble} roughness={0.35} metalness={0.08} />
      </mesh>
      <mesh position={[0, height * 0.5, 0]}>
        <boxGeometry args={[width * 0.72, height * 0.7, width * 0.72]} />
        <meshStandardMaterial color={marble} roughness={0.32} metalness={0.1} />
      </mesh>
      <mesh position={[0, height * 0.88, 0]}>
        <boxGeometry args={[width * 0.95, height * 0.08, width * 0.95]} />
        <meshStandardMaterial color={collar} metalness={0.85} roughness={0.28} />
      </mesh>
      <mesh position={[0, height, 0]}>
        <boxGeometry args={[width, height * 0.06, width]} />
        <meshStandardMaterial color={marble} roughness={0.3} metalness={0.12} />
      </mesh>
    </group>
  );
}

/** Dark futuristic plinth for 2026. */
function TechPedestal({ height = 1.15, width = 0.85 }: { height?: number; width?: number }) {
  return (
    <group>
      <mesh position={[0, height * 0.1, 0]}>
        <boxGeometry args={[width * 1.2, height * 0.12, width * 1.2]} />
        <meshStandardMaterial color="#1a1a1c" roughness={0.4} metalness={0.35} />
      </mesh>
      <mesh position={[0, height * 0.48, 0]}>
        <boxGeometry args={[width * 0.78, height * 0.65, width * 0.78]} />
        <meshStandardMaterial color="#2a2a2e" roughness={0.38} metalness={0.4} />
      </mesh>
      <mesh position={[0, height * 0.86, 0]}>
        <boxGeometry args={[width * 1.02, height * 0.07, width * 1.02]} />
        <meshStandardMaterial color="#e0b56a" metalness={0.9} roughness={0.22} />
      </mesh>
      <mesh position={[0, height, 0]}>
        <boxGeometry args={[width, height * 0.05, width]} />
        <meshStandardMaterial color="#121214" roughness={0.35} metalness={0.45} />
      </mesh>
    </group>
  );
}

function SoftArmillary({ color, scale = 1 }: { color: string; scale?: number }) {
  const ring = { color, metalness: 0.92, roughness: 0.16, emissive: "#ffc878", emissiveIntensity: 0.7 };
  return (
    <group scale={scale}>
      <mesh>
        <torusGeometry args={[0.42, 0.032, 12, 36]} />
        <meshStandardMaterial {...ring} />
      </mesh>
      <mesh rotation={[1.1, 0.35, 0]}>
        <torusGeometry args={[0.42, 0.028, 12, 36]} />
        <meshStandardMaterial {...ring} emissiveIntensity={0.55} />
      </mesh>
      <mesh rotation={[0.25, 1.2, 0.4]}>
        <torusGeometry args={[0.34, 0.024, 10, 28]} />
        <meshStandardMaterial {...ring} emissiveIntensity={0.5} />
      </mesh>
      <mesh rotation={[0.8, 0.9, 0.2]}>
        <torusGeometry args={[0.26, 0.02, 10, 24]} />
        <meshStandardMaterial {...ring} emissiveIntensity={0.45} />
      </mesh>
      <mesh>
        <sphereGeometry args={[0.18, 16, 16]} />
        <meshStandardMaterial
          color="#ffe2a8"
          metalness={0.95}
          roughness={0.1}
          emissive="#ffb84a"
          emissiveIntensity={3.4}
          toneMapped={false}
        />
      </mesh>
      {/* Soft fake bloom discs around the core */}
      <mesh>
        <sphereGeometry args={[0.32, 16, 16]} />
        <meshBasicMaterial color="#ffc878" transparent opacity={0.18} toneMapped={false} depthWrite={false} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.02, 0]}>
        <circleGeometry args={[0.7, 24]} />
        <meshBasicMaterial color="#ffc878" transparent opacity={0.28} toneMapped={false} depthWrite={false} />
      </mesh>
    </group>
  );
}

/** Multi-arm chandelier hung under the ceiling — arms + cups, no stray wall bulbs. */
function Chandelier({ color }: { color: string }) {
  return (
    <group>
      <mesh position={[0, 0.72, 0]}>
        <cylinderGeometry args={[0.025, 0.025, 0.7, 8]} />
        <meshStandardMaterial color={color} metalness={0.9} roughness={0.25} />
      </mesh>
      <mesh position={[0, 0.32, 0]}>
        <torusGeometry args={[0.55, 0.03, 10, 32]} />
        <meshStandardMaterial color={color} metalness={0.92} roughness={0.22} />
      </mesh>
      <mesh position={[0, 0.38, 0]}>
        <sphereGeometry args={[0.08, 12, 12]} />
        <meshStandardMaterial color={color} metalness={0.9} roughness={0.25} />
      </mesh>
      {Array.from({ length: 8 }, (_, i) => {
        const a = (i / 8) * Math.PI * 2;
        const x = Math.cos(a) * 0.55;
        const z = Math.sin(a) * 0.55;
        return (
          <group key={i} position={[x, 0.32, z]}>
            <mesh position={[0, -0.12, 0]}>
              <cylinderGeometry args={[0.01, 0.01, 0.24, 6]} />
              <meshStandardMaterial color={color} metalness={0.9} roughness={0.25} />
            </mesh>
            <mesh position={[0, -0.26, 0]}>
              <cylinderGeometry args={[0.05, 0.035, 0.06, 10]} />
              <meshStandardMaterial color={color} metalness={0.88} roughness={0.28} />
            </mesh>
            <mesh position={[0, -0.3, 0]}>
              <sphereGeometry args={[0.045, 10, 10]} />
              <meshStandardMaterial
                color="#ffe8c0"
                emissive="#ffd7a0"
                emissiveIntensity={1.4}
                toneMapped={false}
                roughness={0.35}
              />
            </mesh>
          </group>
        );
      })}
    </group>
  );
}

/** Flush wall sconce — soft emissive panel, kept below the crown moulding. */
function WallSconce({
  position,
  rotation = [0, 0, 0],
}: {
  position: [number, number, number];
  rotation?: [number, number, number];
}) {
  return (
    <group position={position} rotation={rotation}>
      <mesh position={[0, 0, 0.02]}>
        <boxGeometry args={[0.14, 0.32, 0.05]} />
        <meshStandardMaterial color="#c9a227" metalness={0.85} roughness={0.3} />
      </mesh>
      <mesh position={[0, 0, 0.055]}>
        <boxGeometry args={[0.09, 0.2, 0.02]} />
        <meshStandardMaterial color="#ffe8c0" emissive="#ffcc80" emissiveIntensity={1.6} toneMapped={false} />
      </mesh>
    </group>
  );
}

/**
 * Tall glowing arched doorway for 2026 — bright white strip outline, soft bloom
 * halo, and a dark recessed void (no warm fill, no point lights).
 *
 * Local frame after the Y rotation: +X = along the left wall, +Y = up, +Z = into room.
 */
function LightStripPortal({ along }: { along: number; emissive?: string }) {
  const strip = 0.11;
  const halfW = 0.72;
  const postH = WALL_HEIGHT * 0.62;
  const archR = halfW;
  const voidH = postH + archR * 0.92;
  const stripMat = {
    color: "#ffffff",
    emissive: "#f5fbff",
    emissiveIntensity: 7.2,
    toneMapped: false as const,
    roughness: 0.12,
    metalness: 0.04,
  };
  // Approximate the semicircle with short box segments so the arch reads from any angle.
  const archSegs = 14;
  const archPieces = Array.from({ length: archSegs }, (_, i) => {
    const t0 = (i / archSegs) * Math.PI;
    const t1 = ((i + 1) / archSegs) * Math.PI;
    const tm = (t0 + t1) / 2;
    const x = Math.cos(tm) * archR;
    const y = postH + Math.sin(tm) * archR;
    const ang = tm - Math.PI / 2;
    const chord = 2 * archR * Math.sin((t1 - t0) / 2);
    return { x, y, ang, chord: Math.max(chord, strip) };
  });
  return (
    <group position={[0.18, 0, along]} rotation={[0, Math.PI / 2, 0]}>
      {/* Soft cool bloom plane behind the doorway */}
      <mesh position={[0, voidH * 0.52, -0.22]}>
        <planeGeometry args={[halfW * 3.1, voidH * 1.35]} />
        <meshBasicMaterial color="#cfe6ff" transparent opacity={0.28} toneMapped={false} depthWrite={false} />
      </mesh>
      {/* Recessed black void — sits just behind the light frame */}
      <mesh position={[0, voidH * 0.5, -0.1]}>
        <planeGeometry args={[halfW * 1.92, voidH]} />
        <meshBasicMaterial color="#000000" />
      </mesh>
      {/* Inner dark box for depth */}
      <mesh position={[0, voidH * 0.48, -0.32]}>
        <boxGeometry args={[halfW * 1.7, voidH * 0.92, 0.35]} />
        <meshBasicMaterial color="#050508" />
      </mesh>
      {/* Vertical light posts */}
      <mesh position={[-halfW, postH / 2, 0.03]}>
        <boxGeometry args={[strip, postH, strip]} />
        <meshStandardMaterial {...stripMat} />
      </mesh>
      <mesh position={[halfW, postH / 2, 0.03]}>
        <boxGeometry args={[strip, postH, strip]} />
        <meshStandardMaterial {...stripMat} />
      </mesh>
      {/* Soft bloom posts */}
      <mesh position={[-halfW - 0.08, postH / 2, -0.01]}>
        <boxGeometry args={[strip * 0.9, postH, strip * 0.35]} />
        <meshBasicMaterial color="#ffffff" transparent opacity={0.42} toneMapped={false} depthWrite={false} />
      </mesh>
      <mesh position={[halfW + 0.08, postH / 2, -0.01]}>
        <boxGeometry args={[strip * 0.9, postH, strip * 0.35]} />
        <meshBasicMaterial color="#ffffff" transparent opacity={0.42} toneMapped={false} depthWrite={false} />
      </mesh>
      {/* Segmented arch crown + outer halo */}
      {archPieces.map((piece) => (
        <group key={`arch-${piece.x.toFixed(3)}-${piece.y.toFixed(3)}`}>
          <mesh position={[piece.x, piece.y, 0.03]} rotation={[0, 0, piece.ang]}>
            <boxGeometry args={[piece.chord * 1.15, strip, strip]} />
            <meshStandardMaterial {...stripMat} />
          </mesh>
          <mesh position={[piece.x * 1.12, postH + (piece.y - postH) * 1.12, -0.01]} rotation={[0, 0, piece.ang]}>
            <boxGeometry args={[piece.chord * 1.2, strip * 0.7, strip * 0.35]} />
            <meshBasicMaterial color="#ffffff" transparent opacity={0.4} toneMapped={false} depthWrite={false} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

/** Vertical light poles framing the walls (sole set — not duplicated in RoomShell). */
function WallLightPoles() {
  // Cool white strips to match the Figma 2026 light architecture.
  const color = "#f4f8ff";
  const poles: Array<{ wall: "left" | "right"; along: number }> = [
    { wall: "left", along: ROOM_SIZE * 0.08 },
    { wall: "left", along: ROOM_SIZE * 0.52 },
    { wall: "right", along: ROOM_SIZE * 0.08 },
    { wall: "right", along: ROOM_SIZE * 0.42 },
    { wall: "right", along: ROOM_SIZE * 0.72 },
    { wall: "right", along: ROOM_SIZE * 0.92 },
  ];
  return (
    <group>
      {poles.map((pole) => {
        const pos: [number, number, number] =
          pole.wall === "left" ? [0.1, WALL_HEIGHT * 0.45, pole.along] : [pole.along, WALL_HEIGHT * 0.45, 0.1];
        return (
          <mesh key={`${pole.wall}-${pole.along}`} position={pos}>
            <boxGeometry args={[0.07, WALL_HEIGHT * 0.92, 0.07]} />
            <meshStandardMaterial color={color} emissive={color} emissiveIntensity={4.6} toneMapped={false} />
          </mesh>
        );
      })}
    </group>
  );
}

function CaseObject({ variant }: { variant: "ring" | "bar" | "orb" }) {
  if (variant === "ring") {
    return (
      <mesh>
        <torusGeometry args={[0.14, 0.03, 10, 20]} />
        <meshStandardMaterial color="#e0b56a" metalness={0.92} roughness={0.18} emissive="#ffc878" emissiveIntensity={0.35} />
      </mesh>
    );
  }
  if (variant === "bar") {
    return (
      <mesh rotation={[0, 0.4, 0.3]}>
        <boxGeometry args={[0.32, 0.05, 0.05]} />
        <meshStandardMaterial color="#c9a078" metalness={0.88} roughness={0.22} emissive="#c9a078" emissiveIntensity={0.2} />
      </mesh>
    );
  }
  return (
    <mesh>
      <sphereGeometry args={[0.1, 12, 12]} />
      <meshStandardMaterial color="#ffe2a8" metalness={0.9} roughness={0.16} emissive="#ffc878" emissiveIntensity={0.75} />
    </mesh>
  );
}

/** Coded vitrine with visible bronze frame, tinted glass, rim light, and lit base. */
function DisplayVitrine({
  width,
  depth,
  height,
  children,
}: {
  width: number;
  depth: number;
  height: number;
  children?: ReactNode;
}) {
  const frame = "#b8975a";
  const t = 0.075;
  const glass = {
    color: "#6e8fa3",
    transparent: true,
    opacity: 0.48,
    roughness: 0.05,
    metalness: 0.1,
    emissive: "#9ec4de",
    emissiveIntensity: 0.45,
    depthWrite: false,
    toneMapped: false as const,
  };
  return (
    <group>
      {/* Lit base */}
      <mesh position={[0, 0.04, 0]}>
        <boxGeometry args={[width * 1.08, 0.08, depth * 1.08]} />
        <meshStandardMaterial color="#1a1a1c" metalness={0.5} roughness={0.35} />
      </mesh>
      <mesh position={[0, 0.085, 0]}>
        <boxGeometry args={[width * 0.98, 0.02, depth * 0.98]} />
        <meshStandardMaterial color="#ffe2a8" emissive="#ffc878" emissiveIntensity={2.2} toneMapped={false} />
      </mesh>
      {/* Vertical frame posts */}
      {(
        [
          [-width / 2, -depth / 2],
          [width / 2, -depth / 2],
          [-width / 2, depth / 2],
          [width / 2, depth / 2],
        ] as const
      ).map(([x, z]) => (
        <mesh key={`post-${x}-${z}`} position={[x, height / 2 + 0.09, z]}>
          <boxGeometry args={[t, height, t]} />
          <meshStandardMaterial color={frame} metalness={0.85} roughness={0.28} />
        </mesh>
      ))}
      {/* Top frame rails */}
      <mesh position={[0, height + 0.09, -depth / 2]}>
        <boxGeometry args={[width, t, t]} />
        <meshStandardMaterial color={frame} metalness={0.85} roughness={0.28} />
      </mesh>
      <mesh position={[0, height + 0.09, depth / 2]}>
        <boxGeometry args={[width, t, t]} />
        <meshStandardMaterial color={frame} metalness={0.85} roughness={0.28} />
      </mesh>
      <mesh position={[-width / 2, height + 0.09, 0]}>
        <boxGeometry args={[t, t, depth]} />
        <meshStandardMaterial color={frame} metalness={0.85} roughness={0.28} />
      </mesh>
      <mesh position={[width / 2, height + 0.09, 0]}>
        <boxGeometry args={[t, t, depth]} />
        <meshStandardMaterial color={frame} metalness={0.85} roughness={0.28} />
      </mesh>
      {/* Tinted glass panes */}
      <mesh position={[0, height / 2 + 0.09, depth / 2]}>
        <planeGeometry args={[width - t, height - t]} />
        <meshStandardMaterial {...glass} />
      </mesh>
      <mesh position={[0, height / 2 + 0.09, -depth / 2]} rotation={[0, Math.PI, 0]}>
        <planeGeometry args={[width - t, height - t]} />
        <meshStandardMaterial {...glass} />
      </mesh>
      <mesh position={[width / 2, height / 2 + 0.09, 0]} rotation={[0, Math.PI / 2, 0]}>
        <planeGeometry args={[depth - t, height - t]} />
        <meshStandardMaterial {...glass} />
      </mesh>
      <mesh position={[-width / 2, height / 2 + 0.09, 0]} rotation={[0, -Math.PI / 2, 0]}>
        <planeGeometry args={[depth - t, height - t]} />
        <meshStandardMaterial {...glass} />
      </mesh>
      {/* Rim-light strip under the top rail */}
      <mesh position={[0, height + 0.02, 0]}>
        <boxGeometry args={[width * 0.92, 0.015, depth * 0.92]} />
        <meshStandardMaterial color="#ffe8c0" emissive="#ffd7a0" emissiveIntensity={1.8} toneMapped={false} />
      </mesh>
      <group position={[0, 0.14, 0]}>{children}</group>
    </group>
  );
}

function RoomPropsContent({ theme, lite }: { theme: YearTheme; lite: boolean }) {
  const cx = ROOM_SIZE * 0.5;
  const cz = ROOM_SIZE * 0.5;
  const portal = WALL_PROP_PLACEMENTS[2026].portal;

  return (
    <group>
      {/* 2024 — strong centrepiece trophy */}
      {theme.year === 2024 && (
        <group position={[cx, 0, cz]}>
          <Pedestal height={1.55} width={1.2} marble="#ddd5c8" />
          <PropModel src={PROP.trophy} position={[0, 1.65, 0]} scale={1.15} />
          {!lite && (
            <>
              <PropModel src={PROP.rope} position={[0, 0, 0]} rotation={[0, 0.4, 0]} scale={1.6} color={theme.rope} />
              <PropModel src={PROP.rope} position={[0, 0, 0]} rotation={[0, 2.1, 0]} scale={1.6} color={theme.rope} />
              <PropModel src={PROP.rope} position={[0, 0, 0]} rotation={[0, 3.8, 0]} scale={1.6} color={theme.rope} />
            </>
          )}
        </group>
      )}

      {/* 2025 — bust centrepiece + denser side props */}
      {theme.year === 2025 && (
        <group position={[ROOM_SIZE * 0.4, 0, ROOM_SIZE * 0.4]}>
          <Pedestal height={1.45} width={0.95} marble="#efe8dc" />
          <PropModel src={PROP.bust} position={[0, 1.5, 0]} scale={1.25} />
          {!lite && (
            <>
              <PropModel
                src={PROP.rope}
                position={[0.2, 0, -1.65]}
                rotation={[0, Math.PI / 2, 0]}
                scale={1.35}
                color="#1a1a1a"
              />
              <PropModel src={PROP.rope} position={[-1.6, 0, 0.2]} scale={1.35} color="#1a1a1a" />
            </>
          )}
        </group>
      )}

      {/* 2026 — large armillary centrepiece */}
      {theme.year === 2026 && (
        <group position={[cx, 0, cz]}>
          <TechPedestal height={1.35} width={1.35} />
          <group position={[0, 1.75, 0]}>
            <SoftArmillary color="#e8c878" scale={3.05} />
          </group>
        </group>
      )}

      <PropModel
        src={PROP.bench}
        position={
          theme.year === 2026
            ? [ROOM_SIZE * 0.42, 0, ROOM_SIZE * 0.62]
            : [ROOM_SIZE * 0.55, 0, ROOM_SIZE * 0.82]
        }
        rotation={[0, -0.35, 0]}
        scale={theme.year === 2026 ? 1.55 : theme.year === 2025 ? 1.3 : 1.25}
        color={theme.year === 2024 ? theme.fabric : "#151515"}
      />

      {!lite && (
        <>
          <PropModel src={PROP.plant} position={[1.15, 0, ROOM_SIZE * 0.14]} scale={1.15} />
          <PropModel src={PROP.plant2} position={[ROOM_SIZE * 0.86, 0, ROOM_SIZE * 0.86]} scale={1.1} />
        </>
      )}
      {lite && <PropModel src={PROP.plant2} position={[1.15, 0, ROOM_SIZE * 0.16]} scale={1.0} />}

      {theme.year === 2024 && (
        <>
          {!lite && (
            <>
              <group position={[ROOM_SIZE * 0.78, 0, 2.1]}>
                <Pedestal height={1.35} width={0.72} marble="#efe8dc" />
                <PropModel
                  src={PROP.bust}
                  position={[0, 1.4, 0]}
                  scale={1.15}
                  color="#d8d0c4"
                  metalness={0.12}
                  roughness={0.55}
                />
              </group>
              <group position={[2.1, 0, ROOM_SIZE * 0.72]}>
                <Pedestal height={1.25} width={0.68} marble="#e8e0d4" />
                <PropModel
                  src={PROP.sculpture}
                  position={[0, 1.3, 0]}
                  scale={0.95}
                  color="#c9a45c"
                  metalness={0.7}
                  roughness={0.3}
                />
              </group>
            </>
          )}
          {WALL_PROP_PLACEMENTS[2024].sconces.map((sconce) =>
            sconce.wall === "left" ? (
              <WallSconce
                key={`sconce-${sconce.wall}-${sconce.along}`}
                position={[0.12, sconce.y, sconce.along]}
                rotation={[0, Math.PI / 2, 0]}
              />
            ) : (
              <WallSconce
                key={`sconce-${sconce.wall}-${sconce.along}`}
                position={[sconce.along, sconce.y, 0.12]}
              />
            ),
          )}
          <group position={[cx, WALL_HEIGHT - 1.05, cz]}>
            <Chandelier color={theme.frame} />
          </group>
        </>
      )}

      {theme.year === 2025 && !lite && (
        <>
          <group position={[ROOM_SIZE * 0.78, 0, 2.0]}>
            <Pedestal height={1.15} width={0.65} marble="#efe8dc" />
            <PropModel
              src={PROP.sculpture}
              position={[0, 1.2, 0]}
              scale={0.95}
              color="#b8953a"
              metalness={0.72}
              roughness={0.32}
            />
          </group>
          <group position={[2.0, 0, ROOM_SIZE * 0.68]}>
            <Pedestal height={1.05} width={0.6} marble="#e8e4dc" />
            <PropModel
              src={PROP.sculpture}
              position={[0, 1.1, 0]}
              scale={0.85}
              color="#d8d0c4"
              metalness={0.2}
              roughness={0.5}
            />
          </group>
          <group position={[ROOM_SIZE * 0.68, 0, ROOM_SIZE * 0.28]}>
            <Pedestal height={0.65} width={0.9} marble="#1a1a1a" collar="#888888" />
            <mesh position={[0, 0.72, 0]}>
              <boxGeometry args={[0.45, 0.1, 0.28]} />
              <meshStandardMaterial color="#c9a45c" metalness={0.75} roughness={0.3} />
            </mesh>
          </group>
          <PropModel src={PROP.plant} position={[ROOM_SIZE * 0.22, 0, ROOM_SIZE * 0.82]} scale={1.25} />
        </>
      )}

      {theme.year === 2026 && (
        <>
          <LightStripPortal along={portal.along} />
          <WallLightPoles />

          {/* Pull props toward the centre so the floor reads curated, not empty. */}
          <group position={[ROOM_SIZE * 0.58, 0, 2.55]}>
            <TechPedestal height={1.45} width={0.55} />
            <PropModel
              src={PROP.sculpture}
              position={[0, 1.52, 0]}
              scale={1.15}
              color="#e8e4dc"
              metalness={0.25}
              roughness={0.4}
            />
          </group>
          <group position={[2.55, 0, ROOM_SIZE * 0.55]}>
            <TechPedestal height={1.35} width={0.52} />
            <PropModel
              src={PROP.bust}
              position={[0, 1.4, 0]}
              scale={1.1}
              color="#d0d0d4"
              metalness={0.2}
              roughness={0.45}
            />
          </group>
          {!lite && (
            <group position={[ROOM_SIZE * 0.38, 0, ROOM_SIZE * 0.68]}>
              <TechPedestal height={1.2} width={0.48} />
              <PropModel
                src={PROP.sculpture}
                position={[0, 1.25, 0]}
                scale={0.9}
                color="#c0c4c8"
                metalness={0.55}
                roughness={0.28}
              />
            </group>
          )}

          <group position={[ROOM_SIZE * 0.68, 0, ROOM_SIZE * 0.34]} rotation={[0, -0.2, 0]}>
            <DisplayVitrine width={1.45} depth={0.78} height={0.62}>
              <group position={[0, 0.16, 0]} scale={1.15}>
                <CaseObject variant="ring" />
              </group>
              <group position={[0.32, 0.14, 0.06]} scale={1.2}>
                <CaseObject variant="orb" />
              </group>
              <group position={[-0.32, 0.14, -0.05]} scale={1.15}>
                <CaseObject variant="bar" />
              </group>
            </DisplayVitrine>
          </group>
          <group position={[ROOM_SIZE * 0.78, 0, ROOM_SIZE * 0.55]} rotation={[0, -0.15, 0]}>
            <DisplayVitrine width={0.72} depth={0.72} height={1.05}>
              <group position={[0, 0.38, 0]} scale={1.05}>
                <CaseObject variant="orb" />
              </group>
            </DisplayVitrine>
          </group>
          {!lite && (
            <group position={[ROOM_SIZE * 0.3, 0, ROOM_SIZE * 0.5]} rotation={[0, 0.35, 0]}>
              <DisplayVitrine width={0.72} depth={0.72} height={1.25}>
                <group position={[0, 0.5, 0]} scale={0.85}>
                  <SoftArmillary color="#e8c878" />
                </group>
              </DisplayVitrine>
            </group>
          )}

          <PropModel src={PROP.plant} position={[ROOM_SIZE * 0.82, 0, ROOM_SIZE * 0.7]} scale={1.2} />
          {!lite && <PropModel src={PROP.plant2} position={[ROOM_SIZE * 0.5, 0, ROOM_SIZE * 0.82]} scale={1.15} />}
        </>
      )}
    </group>
  );
}

export default function RoomProps({ theme, lite }: { theme: YearTheme; lite: boolean }) {
  return (
    <Suspense fallback={null}>
      <RoomPropsContent theme={theme} lite={lite} />
    </Suspense>
  );
}
