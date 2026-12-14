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
  const ring = { color, metalness: 0.92, roughness: 0.18, emissive: "#ffc878", emissiveIntensity: 0.35 };
  return (
    <group scale={scale}>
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
      <mesh rotation={[0.8, 0.9, 0.2]}>
        <torusGeometry args={[0.26, 0.02, 10, 24]} />
        <meshStandardMaterial {...ring} emissiveIntensity={0.18} />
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

/** Emissive portal arch for 2026 — coded geometry, no point lights. */
function LightStripPortal({ along, emissive }: { along: number; emissive: string }) {
  const h = WALL_HEIGHT * 0.92;
  const w = 1.45;
  const strip = 0.07;
  return (
    <group position={[0.14, 0, along]} rotation={[0, Math.PI / 2, 0]}>
      {/* Dark frame */}
      <mesh position={[-w / 2, h / 2, 0]}>
        <boxGeometry args={[strip * 1.4, h, 0.12]} />
        <meshStandardMaterial color="#1a1a1c" roughness={0.45} metalness={0.3} />
      </mesh>
      <mesh position={[w / 2, h / 2, 0]}>
        <boxGeometry args={[strip * 1.4, h, 0.12]} />
        <meshStandardMaterial color="#1a1a1c" roughness={0.45} metalness={0.3} />
      </mesh>
      <mesh position={[0, h - strip * 0.5, 0]}>
        <boxGeometry args={[w + strip * 1.4, strip * 1.4, 0.12]} />
        <meshStandardMaterial color="#1a1a1c" roughness={0.45} metalness={0.3} />
      </mesh>
      {/* Emissive strips */}
      <mesh position={[-w / 2, h / 2, 0.07]}>
        <boxGeometry args={[strip, h * 0.96, 0.04]} />
        <meshStandardMaterial color={emissive} emissive={emissive} emissiveIntensity={4.2} toneMapped={false} />
      </mesh>
      <mesh position={[w / 2, h / 2, 0.07]}>
        <boxGeometry args={[strip, h * 0.96, 0.04]} />
        <meshStandardMaterial color={emissive} emissive={emissive} emissiveIntensity={4.2} toneMapped={false} />
      </mesh>
      <mesh position={[0, h - strip, 0.07]}>
        <boxGeometry args={[w, strip, 0.04]} />
        <meshStandardMaterial color={emissive} emissive={emissive} emissiveIntensity={4.2} toneMapped={false} />
      </mesh>
      {/* Soft inner glow plane */}
      <mesh position={[0, h * 0.45, -0.02]}>
        <planeGeometry args={[w * 0.88, h * 0.82]} />
        <meshStandardMaterial
          color="#0a0a0c"
          emissive={emissive}
          emissiveIntensity={0.35}
          transparent
          opacity={0.55}
          toneMapped={false}
        />
      </mesh>
    </group>
  );
}

/** Vertical light poles only in the wall end margins (clear of hero paintings). */
function WallLightPoles({ emissive }: { emissive: string }) {
  const poles: Array<{ wall: "left" | "right"; along: number }> = [
    { wall: "left", along: ROOM_SIZE * 0.08 },
    { wall: "right", along: ROOM_SIZE * 0.08 },
    { wall: "right", along: ROOM_SIZE * 0.92 },
  ];
  return (
    <group>
      {poles.map((pole) => {
        const pos: [number, number, number] =
          pole.wall === "left" ? [0.1, WALL_HEIGHT * 0.45, pole.along] : [pole.along, WALL_HEIGHT * 0.45, 0.1];
        return (
          <mesh key={`${pole.wall}-${pole.along}`} position={pos}>
            <boxGeometry args={[0.055, WALL_HEIGHT * 0.88, 0.055]} />
            <meshStandardMaterial color={emissive} emissive={emissive} emissiveIntensity={3.4} toneMapped={false} />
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
        <torusGeometry args={[0.12, 0.025, 10, 20]} />
        <meshStandardMaterial color="#e0b56a" metalness={0.92} roughness={0.2} />
      </mesh>
    );
  }
  if (variant === "bar") {
    return (
      <mesh rotation={[0, 0.4, 0.3]}>
        <boxGeometry args={[0.28, 0.04, 0.04]} />
        <meshStandardMaterial color="#c9a078" metalness={0.88} roughness={0.24} />
      </mesh>
    );
  }
  return (
    <mesh>
      <sphereGeometry args={[0.08, 12, 12]} />
      <meshStandardMaterial color="#ffe2a8" metalness={0.9} roughness={0.18} emissive="#ffc878" emissiveIntensity={0.4} />
    </mesh>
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
          <Pedestal height={1.35} width={0.92} marble="#ddd5c8" />
          <PropModel src={PROP.trophy} position={[0, 1.42, 0]} scale={0.72} />
          {!lite && (
            <>
              <PropModel src={PROP.rope} position={[0, 0, 0]} rotation={[0, 0.4, 0]} scale={1.35} color={theme.rope} />
              <PropModel src={PROP.rope} position={[0, 0, 0]} rotation={[0, 2.1, 0]} scale={1.35} color={theme.rope} />
              <PropModel src={PROP.rope} position={[0, 0, 0]} rotation={[0, 3.8, 0]} scale={1.35} color={theme.rope} />
            </>
          )}
        </group>
      )}

      {/* 2025 — bust centrepiece + denser side props */}
      {theme.year === 2025 && (
        <group position={[ROOM_SIZE * 0.4, 0, ROOM_SIZE * 0.4]}>
          <Pedestal height={1.28} width={0.78} marble="#efe8dc" />
          <PropModel src={PROP.bust} position={[0, 1.32, 0]} scale={1.05} />
          {!lite && (
            <>
              <PropModel
                src={PROP.rope}
                position={[0.15, 0, -1.45]}
                rotation={[0, Math.PI / 2, 0]}
                scale={1.15}
                color="#1a1a1a"
              />
              <PropModel src={PROP.rope} position={[-1.4, 0, 0.15]} scale={1.15} color="#1a1a1a" />
            </>
          )}
        </group>
      )}

      {/* 2026 — large armillary centrepiece */}
      {theme.year === 2026 && (
        <group position={[cx, 0, cz]}>
          <TechPedestal height={1.2} width={1.05} />
          <group position={[0, 1.55, 0]}>
            <SoftArmillary color="#e0b56a" scale={2.05} />
          </group>
        </group>
      )}

      <PropModel
        src={PROP.bench}
        position={[ROOM_SIZE * 0.58, 0, ROOM_SIZE * 0.78]}
        rotation={[0, -0.35, 0]}
        scale={theme.year === 2026 ? 1.25 : theme.year === 2025 ? 1.15 : 1.1}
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
              <group position={[ROOM_SIZE * 0.82, 0, 1.55]}>
                <Pedestal height={1.15} width={0.62} marble="#efe8dc" />
                <PropModel
                  src={PROP.bust}
                  position={[0, 1.18, 0]}
                  scale={0.95}
                  color="#d8d0c4"
                  metalness={0.12}
                  roughness={0.55}
                />
              </group>
              <group position={[1.55, 0, ROOM_SIZE * 0.78]}>
                <Pedestal height={1.05} width={0.55} marble="#e8e0d4" />
                <PropModel
                  src={PROP.sculpture}
                  position={[0, 1.1, 0]}
                  scale={0.72}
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
          <group position={[ROOM_SIZE * 0.84, 0, 1.55]}>
            <Pedestal height={0.95} width={0.52} marble="#efe8dc" />
            <PropModel
              src={PROP.sculpture}
              position={[0, 1.0, 0]}
              scale={0.78}
              color="#b8953a"
              metalness={0.72}
              roughness={0.32}
            />
          </group>
          <group position={[1.5, 0, ROOM_SIZE * 0.72]}>
            <Pedestal height={0.85} width={0.48} marble="#e8e4dc" />
            <PropModel
              src={PROP.sculpture}
              position={[0, 0.9, 0]}
              scale={0.65}
              color="#d8d0c4"
              metalness={0.2}
              roughness={0.5}
            />
          </group>
          <group position={[ROOM_SIZE * 0.72, 0, ROOM_SIZE * 0.22]}>
            <Pedestal height={0.55} width={0.7} marble="#1a1a1a" collar="#888888" />
            <mesh position={[0, 0.62, 0]}>
              <boxGeometry args={[0.35, 0.08, 0.22]} />
              <meshStandardMaterial color="#c9a45c" metalness={0.75} roughness={0.3} />
            </mesh>
          </group>
          <PropModel src={PROP.plant} position={[ROOM_SIZE * 0.22, 0, ROOM_SIZE * 0.82]} scale={1.05} />
        </>
      )}

      {theme.year === 2026 && (
        <>
          <LightStripPortal along={portal.along} emissive={theme.emissive} />
          {!lite && <WallLightPoles emissive={theme.emissive} />}

          {/* Tall statues on plinths */}
          {!lite && (
            <>
              <group position={[ROOM_SIZE * 0.68, 0, 1.45]}>
                <TechPedestal height={1.35} width={0.48} />
                <PropModel
                  src={PROP.sculpture}
                  position={[0, 1.4, 0]}
                  scale={0.95}
                  color="#e8e4dc"
                  metalness={0.25}
                  roughness={0.4}
                />
              </group>
              <group position={[1.5, 0, ROOM_SIZE * 0.62]}>
                <TechPedestal height={1.25} width={0.45} />
                <PropModel
                  src={PROP.bust}
                  position={[0, 1.3, 0]}
                  scale={0.9}
                  color="#d0d0d4"
                  metalness={0.2}
                  roughness={0.45}
                />
              </group>
              <group position={[ROOM_SIZE * 0.28, 0, ROOM_SIZE * 0.78]}>
                <TechPedestal height={1.1} width={0.42} />
                <PropModel
                  src={PROP.sculpture}
                  position={[0, 1.15, 0]}
                  scale={0.72}
                  color="#c0c4c8"
                  metalness={0.55}
                  roughness={0.28}
                />
              </group>

              {/* Display cases with objects */}
              <group position={[ROOM_SIZE * 0.78, 0, ROOM_SIZE * 0.28]} rotation={[0, -0.2, 0]}>
                <PropModel src={PROP.glassCase} position={[0, 0, 0]} scale={1.35} glass color="#2a2a2e" />
                <group position={[0, 0.55, 0]}>
                  <CaseObject variant="ring" />
                </group>
                <group position={[0.22, 0.52, 0.05]}>
                  <CaseObject variant="orb" />
                </group>
                <group position={[-0.2, 0.5, -0.04]}>
                  <CaseObject variant="bar" />
                </group>
              </group>
              <group position={[ROOM_SIZE * 0.22, 0, ROOM_SIZE * 0.55]} rotation={[0, 0.4, 0]}>
                <PropModel src={PROP.glassTall} position={[0, 0, 0]} scale={1.15} glass color="#2a2a2e" />
                <group position={[0, 0.85, 0]} scale={0.55}>
                  <SoftArmillary color="#e0b56a" />
                </group>
              </group>

              <PropModel src={PROP.plant} position={[ROOM_SIZE * 0.9, 0, ROOM_SIZE * 0.55]} scale={1.05} />
              <PropModel src={PROP.plant2} position={[ROOM_SIZE * 0.48, 0, ROOM_SIZE * 0.92]} scale={1.0} />
            </>
          )}

          {/* Lite phones still get a case + side plinth so the room isn't empty. */}
          {lite && (
            <>
              <group position={[ROOM_SIZE * 0.7, 0, 1.4]}>
                <TechPedestal height={1.05} width={0.4} />
                <group position={[0, 1.2, 0]} scale={0.7}>
                  <SoftArmillary color="#e0b56a" />
                </group>
              </group>
              <group position={[ROOM_SIZE * 0.75, 0, ROOM_SIZE * 0.3]}>
                <PropModel src={PROP.glassCase} position={[0, 0, 0]} scale={1.15} glass color="#2a2a2e" />
                <group position={[0, 0.5, 0]}>
                  <CaseObject variant="ring" />
                </group>
              </group>
            </>
          )}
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
