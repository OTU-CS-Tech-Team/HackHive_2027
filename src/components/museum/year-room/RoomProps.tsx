"use client";

import { Suspense } from "react";
import PropModel, { PROP } from "./PropModel";
import { WALL_PROP_PLACEMENTS } from "./wallOccupancy";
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
  const ring = { color, metalness: 0.92, roughness: 0.18, emissive: "#ffc878", emissiveIntensity: 0.35 };
  return (
    <group scale={1}>
      <mesh>
        <torusGeometry args={[0.42, 0.032, 12, 36]} />
        <meshStandardMaterial {...ring} />
      </mesh>
      <mesh rotation={[1.1, 0.35, 0]}>
        <torusGeometry args={[0.42, 0.028, 12, 36]} />
        <meshStandardMaterial {...ring} emissiveIntensity={0.28} />
      </mesh>
      <mesh rotation={[0.25, 1.2, 0.4]}>
        <torusGeometry args={[0.34, 0.024, 10, 28]} />
        <meshStandardMaterial {...ring} emissiveIntensity={0.22} />
      </mesh>
      <mesh>
        <sphereGeometry args={[0.14, 16, 16]} />
        <meshStandardMaterial
          color="#ffe2a8"
          metalness={0.95}
          roughness={0.16}
          emissive="#ffc878"
          emissiveIntensity={0.9}
          toneMapped={false}
        />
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

function RoomPropsContent({ theme, lite }: { theme: YearTheme; lite: boolean }) {
  const cx = ROOM_SIZE * 0.5;
  const cz = ROOM_SIZE * 0.5;

  return (
    <group>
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

      {/* 2026 — brighter armillary as centrepiece (glass optional, kept open for visibility). */}
      {theme.year === 2026 && (
        <group position={[cx, 0, cz]}>
          <Pedestal height={0.9} width={0.55} marble="#d8d4cc" />
          <group position={[0, 1.28, 0]} scale={1.15}>
            <SoftArmillary color="#e0b56a" />
            <mesh>
              <sphereGeometry args={[0.12, 16, 16]} />
              <meshStandardMaterial
                color="#ffe2a8"
                emissive="#ffc878"
                emissiveIntensity={0.85}
                metalness={0.9}
                roughness={0.2}
                toneMapped={false}
              />
            </mesh>
          </group>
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
            <group position={[ROOM_SIZE * 0.82, 0, 1.35]}>
              <Pedestal height={0.9} width={0.48} marble="#efe8dc" />
              {/* Tint kills the white backplane some bust GLBs ship with. */}
              <PropModel
                src={PROP.bust}
                position={[0, 0.92, 0]}
                scale={0.72}
                color="#d8d0c4"
                metalness={0.12}
                roughness={0.55}
              />
            </group>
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
          <group position={[ROOM_SIZE * 0.86, 0, 1.35]}>
            <Pedestal height={0.7} width={0.38} marble="#efe8dc" />
            {/* Bronze finish — white sculpture.glb was reading as a tall blank slab. */}
            <PropModel
              src={PROP.sculpture}
              position={[0, 0.72, 0]}
              scale={0.55}
              color="#b8953a"
              metalness={0.72}
              roughness={0.32}
            />
          </group>
          {WALL_PROP_PLACEMENTS[2025].banners.map((banner) =>
            banner.wall === "left" ? (
              <PropModel
                key={`banner-${banner.wall}-${banner.along}`}
                src={PROP.banner}
                position={[0.28, banner.y, banner.along]}
                rotation={[0, Math.PI / 2, 0]}
                scale={0.85}
                color={theme.fabric}
              />
            ) : (
              <PropModel
                key={`banner-${banner.wall}-${banner.along}`}
                src={PROP.banner}
                position={[banner.along, banner.y, 0.28]}
                scale={0.85}
                color={theme.fabric}
              />
            ),
          )}
        </>
      )}

      {theme.year === 2026 && !lite && (
        <>
          {/* Side pedestals with visible metal pieces — empty glass cases looked unfinished. */}
          <group position={[ROOM_SIZE * 0.72, 0, 1.25]}>
            <Pedestal height={0.55} width={0.36} marble="#cfcfcf" />
            <group position={[0, 0.72, 0]} scale={0.55}>
              <SoftArmillary color="#e0b56a" />
            </group>
          </group>
          <group position={[1.35, 0, ROOM_SIZE * 0.66]}>
            <Pedestal height={0.5} width={0.34} marble="#cfcfcf" />
            <mesh position={[0, 0.68, 0]}>
              <torusGeometry args={[0.18, 0.035, 10, 24]} />
              <meshStandardMaterial color="#e0b56a" metalness={0.92} roughness={0.22} />
            </mesh>
            <mesh position={[0, 0.68, 0]} rotation={[1.2, 0.4, 0]}>
              <torusGeometry args={[0.14, 0.025, 10, 20]} />
              <meshStandardMaterial color="#c9a078" metalness={0.9} roughness={0.24} />
            </mesh>
          </group>
          <PropModel src={PROP.plant} position={[ROOM_SIZE * 0.18, 0, ROOM_SIZE * 0.85]} scale={0.85} />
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
