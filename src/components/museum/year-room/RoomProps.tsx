"use client";

import { Suspense } from "react";
import PropModel, { PROP } from "./PropModel";
import { ROOM_SIZE, WALL_HEIGHT, type YearTheme } from "./themes";

/** Slim marble pedestal with a gold collar — not an oversized black block. */
function Pedestal({
  height = 0.95,
  width = 0.55,
  marble = "#e8e2d6",
}: {
  height?: number;
  width?: number;
  marble?: string;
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
        <meshStandardMaterial color="#c9a227" metalness={0.85} roughness={0.28} />
      </mesh>
      <mesh position={[0, height, 0]}>
        <boxGeometry args={[width, height * 0.06, width]} />
        <meshStandardMaterial color={marble} roughness={0.3} metalness={0.12} />
      </mesh>
    </group>
  );
}

function SoftArmillary({ color }: { color: string }) {
  return (
    <group scale={0.85}>
      <mesh>
        <torusGeometry args={[0.38, 0.025, 12, 36]} />
        <meshStandardMaterial color={color} metalness={0.92} roughness={0.22} />
      </mesh>
      <mesh rotation={[1.1, 0.35, 0]}>
        <torusGeometry args={[0.38, 0.02, 12, 36]} />
        <meshStandardMaterial color={color} metalness={0.9} roughness={0.24} />
      </mesh>
      <mesh rotation={[0.25, 1.2, 0.4]}>
        <torusGeometry args={[0.3, 0.018, 10, 28]} />
        <meshStandardMaterial color={color} metalness={0.88} roughness={0.26} />
      </mesh>
      <mesh>
        <sphereGeometry args={[0.1, 16, 16]} />
        <meshStandardMaterial color={color} metalness={0.95} roughness={0.18} />
      </mesh>
    </group>
  );
}

/** Multi-tier chandelier with emissive crystals — no point lights. */
function Chandelier({ color }: { color: string }) {
  return (
    <group>
      <mesh position={[0, 0.35, 0]}>
        <cylinderGeometry args={[0.04, 0.04, 0.7, 8]} />
        <meshStandardMaterial color={color} metalness={0.9} roughness={0.25} />
      </mesh>
      <mesh>
        <torusGeometry args={[0.55, 0.04, 10, 28]} />
        <meshStandardMaterial color={color} metalness={0.92} roughness={0.22} />
      </mesh>
      {Array.from({ length: 8 }, (_, i) => {
        const a = (i / 8) * Math.PI * 2;
        return (
          <group key={i} position={[Math.cos(a) * 0.55, -0.15, Math.sin(a) * 0.55]}>
            <mesh>
              <sphereGeometry args={[0.08, 10, 10]} />
              <meshStandardMaterial
                color="#fff4d0"
                emissive="#ffd7a0"
                emissiveIntensity={2.4}
                toneMapped={false}
                roughness={0.2}
              />
            </mesh>
            <mesh position={[0, 0.18, 0]}>
              <cylinderGeometry args={[0.015, 0.015, 0.25, 6]} />
              <meshStandardMaterial color={color} metalness={0.9} roughness={0.25} />
            </mesh>
          </group>
        );
      })}
      <mesh position={[0, -0.35, 0]}>
        <sphereGeometry args={[0.12, 12, 12]} />
        <meshStandardMaterial color="#fff4d0" emissive="#ffd7a0" emissiveIntensity={2.8} toneMapped={false} />
      </mesh>
    </group>
  );
}

/** Flush wall sconce — emissive glow only, no floating bulb GLB. */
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
        <boxGeometry args={[0.12, 0.28, 0.06]} />
        <meshStandardMaterial color="#c9a227" metalness={0.85} roughness={0.3} />
      </mesh>
      <mesh position={[0, -0.02, 0.08]}>
        <sphereGeometry args={[0.07, 12, 12]} />
        <meshStandardMaterial color="#ffe8c0" emissive="#ffcc80" emissiveIntensity={2.2} toneMapped={false} />
      </mesh>
    </group>
  );
}

function TrackSpots({ along }: { along: "x" | "z" }) {
  const count = 4;
  return (
    <group>
      <mesh position={along === "x" ? [ROOM_SIZE / 2, WALL_HEIGHT - 0.12, 0.2] : [0.2, WALL_HEIGHT - 0.12, ROOM_SIZE / 2]}>
        <boxGeometry args={along === "x" ? [ROOM_SIZE * 0.82, 0.04, 0.06] : [0.06, 0.04, ROOM_SIZE * 0.82]} />
        <meshStandardMaterial color="#151515" metalness={0.5} roughness={0.4} />
      </mesh>
      {Array.from({ length: count }, (_, i) => {
        const t = 0.22 + (i / (count - 1)) * 0.56;
        const x = along === "x" ? ROOM_SIZE * t : 0.28;
        const z = along === "z" ? ROOM_SIZE * t : 0.28;
        return (
          <mesh key={i} position={[x, WALL_HEIGHT - 0.22, z]} rotation={[0.9, 0, 0]}>
            <cylinderGeometry args={[0.04, 0.07, 0.14, 8]} />
            <meshStandardMaterial color="#1a1a1a" metalness={0.4} roughness={0.45} />
          </mesh>
        );
      })}
    </group>
  );
}

function RoomPropsContent({ theme, lite }: { theme: YearTheme; lite: boolean }) {
  const cx = ROOM_SIZE * 0.5;
  const cz = ROOM_SIZE * 0.5;

  return (
    <group>
      {/* Arch / doorway tucked into the near-corner so it never covers paintings. */}
      {theme.year === 2025 ? (
        <PropModel src={PROP.doorway} position={[0.08, 0, ROOM_SIZE * 0.16]} rotation={[0, Math.PI / 2, 0]} scale={0.75} />
      ) : (
        <PropModel
          src={PROP.arch}
          position={[0.1, 0, ROOM_SIZE * 0.16]}
          rotation={[0, Math.PI / 2, 0]}
          scale={0.4}
          color={theme.year === 2026 ? "#6a5540" : "#8a8078"}
        />
      )}

      {/* 2024 — trophy only on marble pedestal */}
      {theme.year === 2024 && (
        <group position={[cx, 0, cz]}>
          <Pedestal height={1.05} width={0.58} marble="#ddd5c8" />
          <PropModel src={PROP.trophy} position={[0, 1.08, 0]} scale={0.42} />
          {!lite && (
            <>
              <PropModel src={PROP.rope} position={[0, 0, 0]} rotation={[0, 0.4, 0]} scale={1.05} color={theme.rope} />
              <PropModel src={PROP.rope} position={[0, 0, 0]} rotation={[0, 2.1, 0]} scale={1.05} color={theme.rope} />
              <PropModel src={PROP.rope} position={[0, 0, 0]} rotation={[0, 3.8, 0]} scale={1.05} color={theme.rope} />
            </>
          )}
        </group>
      )}

      {/* 2025 — bust on marble pedestal, black ropes */}
      {theme.year === 2025 && (
        <group position={[ROOM_SIZE * 0.42, 0, ROOM_SIZE * 0.42]}>
          <Pedestal height={1.1} width={0.6} marble="#efe8dc" />
          <PropModel src={PROP.bust} position={[0, 1.12, 0]} scale={0.85} />
          {!lite && (
            <>
              <PropModel
                src={PROP.rope}
                position={[0.1, 0, -1.25]}
                rotation={[0, Math.PI / 2, 0]}
                scale={0.95}
                color="#1a1a1a"
              />
              <PropModel src={PROP.rope} position={[-1.2, 0, 0.1]} scale={0.95} color="#1a1a1a" />
            </>
          )}
        </group>
      )}

      {/* 2026 — armillary in glass case */}
      {theme.year === 2026 && (
        <group position={[cx, 0, cz]}>
          <Pedestal height={0.85} width={0.52} marble="#c8c8c8" />
          <group position={[0, 1.15, 0]}>
            <SoftArmillary color={theme.metal} />
          </group>
          <PropModel src={PROP.glassTall} position={[0, 0, 0]} scale={0.78} glass />
        </group>
      )}

      <PropModel
        src={PROP.bench}
        position={[ROOM_SIZE * 0.58, 0, ROOM_SIZE * 0.78]}
        rotation={[0, -0.35, 0]}
        scale={1.0}
        color={theme.year === 2024 ? theme.fabric : "#151515"}
      />

      {!lite && (
        <>
          <PropModel src={PROP.plant} position={[1.05, 0, ROOM_SIZE * 0.12]} scale={0.9} />
          <PropModel src={PROP.plant2} position={[ROOM_SIZE * 0.88, 0, ROOM_SIZE * 0.88]} scale={0.85} />
        </>
      )}
      {lite && <PropModel src={PROP.plant2} position={[1.05, 0, ROOM_SIZE * 0.15]} scale={0.8} />}

      {theme.year === 2024 && (
        <>
          {!lite && (
            <>
              <group position={[1.2, 0, ROOM_SIZE * 0.55]}>
                <Pedestal height={0.75} width={0.42} marble="#efe8dc" />
                <PropModel src={PROP.sculpture} position={[0, 0.78, 0]} scale={0.7} color="#f4f0e8" metalness={0.15} roughness={0.45} />
              </group>
              <group position={[ROOM_SIZE * 0.82, 0, 1.2]}>
                <Pedestal height={0.9} width={0.48} marble="#efe8dc" />
                <PropModel src={PROP.bust} position={[0, 0.92, 0]} scale={0.75} />
              </group>
            </>
          )}
          <WallSconce position={[0.12, WALL_HEIGHT * 0.55, ROOM_SIZE * 0.58]} rotation={[0, Math.PI / 2, 0]} />
          <WallSconce position={[ROOM_SIZE * 0.58, WALL_HEIGHT * 0.55, 0.12]} />
          <group position={[cx, WALL_HEIGHT - 0.15, cz]}>
            <Chandelier color={theme.frame} />
          </group>
          {!lite && (
            <>
              <TrackSpots along="x" />
              <TrackSpots along="z" />
            </>
          )}
        </>
      )}

      {theme.year === 2025 && !lite && (
        <>
          <group position={[ROOM_SIZE * 0.86, 0, 1.2]}>
            <Pedestal height={0.7} width={0.4} marble="#efe8dc" />
            <PropModel src={PROP.sculpture} position={[0, 0.72, 0]} scale={0.65} color="#f4f1ea" metalness={0.1} roughness={0.5} />
          </group>
          <PropModel
            src={PROP.banner}
            position={[0.28, WALL_HEIGHT - 0.15, ROOM_SIZE * 0.72]}
            rotation={[0, Math.PI / 2, 0]}
            scale={1.0}
            color={theme.fabric}
          />
          <PropModel src={PROP.banner} position={[ROOM_SIZE * 0.78, WALL_HEIGHT - 0.15, 0.28]} scale={1.0} color={theme.fabric} />
          <TrackSpots along="x" />
          <TrackSpots along="z" />
        </>
      )}

      {theme.year === 2026 && (
        <>
          {!lite && (
            <>
              <PropModel src={PROP.glassCase} position={[ROOM_SIZE * 0.68, 0, 1.15]} scale={1.0} glass />
              <PropModel src={PROP.glassCase} position={[1.25, 0, ROOM_SIZE * 0.62]} scale={0.95} glass />
              <PropModel src={PROP.plant} position={[ROOM_SIZE * 0.18, 0, ROOM_SIZE * 0.85]} scale={0.85} />
              <TrackSpots along="x" />
              <TrackSpots along="z" />
            </>
          )}
          {lite && <PropModel src={PROP.glassCase} position={[ROOM_SIZE * 0.7, 0, 1.2]} scale={0.9} glass />}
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
