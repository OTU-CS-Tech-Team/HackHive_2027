"use client";

import { ROOM_SIZE, WALL_HEIGHT, type YearTheme } from "./themes";

function Pedestal({ position, color = "#1a1a1a", height = 1.1 }: { position: [number, number, number]; color?: string; height?: number }) {
  return (
    <group position={position}>
      <mesh position={[0, height / 2, 0]} castShadow>
        <boxGeometry args={[0.55, height, 0.55]} />
        <meshStandardMaterial color={color} roughness={0.4} metalness={0.2} />
      </mesh>
      <mesh position={[0, height + 0.04, 0]}>
        <boxGeometry args={[0.62, 0.08, 0.62]} />
        <meshStandardMaterial color={color} roughness={0.35} metalness={0.25} />
      </mesh>
    </group>
  );
}

function Armillary({ position, color }: { position: [number, number, number]; color: string }) {
  return (
    <group position={position}>
      <mesh castShadow>
        <torusGeometry args={[0.38, 0.03, 12, 32]} />
        <meshStandardMaterial color={color} metalness={0.9} roughness={0.25} />
      </mesh>
      <mesh rotation={[Math.PI / 2.4, 0.4, 0]} castShadow>
        <torusGeometry args={[0.38, 0.025, 12, 32]} />
        <meshStandardMaterial color={color} metalness={0.9} roughness={0.25} />
      </mesh>
      <mesh rotation={[0.3, Math.PI / 2.2, 0.5]} castShadow>
        <torusGeometry args={[0.32, 0.02, 10, 28]} />
        <meshStandardMaterial color={color} metalness={0.85} roughness={0.3} />
      </mesh>
      <mesh castShadow>
        <sphereGeometry args={[0.1, 16, 16]} />
        <meshStandardMaterial color={color} metalness={0.95} roughness={0.2} />
      </mesh>
    </group>
  );
}

function RopeRing({
  center,
  radius,
  posts,
  ropeColor,
  metal,
}: {
  center: [number, number, number];
  radius: number;
  posts: number;
  ropeColor: string;
  metal: string;
}) {
  return (
    <group position={center}>
      {Array.from({ length: posts }, (_, i) => {
        const a = (i / posts) * Math.PI * 2;
        const x = Math.cos(a) * radius;
        const z = Math.sin(a) * radius;
        const next = ((i + 1) / posts) * Math.PI * 2;
        const mx = (Math.cos(a) + Math.cos(next)) * 0.5 * radius;
        const mz = (Math.sin(a) + Math.sin(next)) * 0.5 * radius;
        const span = Math.hypot(Math.cos(next) * radius - x, Math.sin(next) * radius - z);
        const angle = Math.atan2(Math.sin(next) - Math.sin(a), Math.cos(next) - Math.cos(a));
        return (
          <group key={i}>
            <mesh position={[x, 0.45, z]} castShadow>
              <cylinderGeometry args={[0.04, 0.045, 0.9, 10]} />
              <meshStandardMaterial color={metal} metalness={0.85} roughness={0.3} />
            </mesh>
            <mesh position={[x, 0.92, z]}>
              <sphereGeometry args={[0.055, 10, 10]} />
              <meshStandardMaterial color={metal} metalness={0.9} roughness={0.25} />
            </mesh>
            <mesh position={[mx, 0.72, mz]} rotation={[0, -angle, Math.PI / 2]}>
              <cylinderGeometry args={[0.025, 0.025, span * 0.92, 8]} />
              <meshStandardMaterial color={ropeColor} roughness={0.85} />
            </mesh>
          </group>
        );
      })}
    </group>
  );
}

function WallRope({ length, ropeColor, metal, along }: { length: number; ropeColor: string; metal: string; along: "x" | "z" }) {
  const posts = 4;
  return (
    <group>
      {Array.from({ length: posts }, (_, i) => {
        const t = (i / (posts - 1)) * length;
        const pos: [number, number, number] = along === "x" ? [t, 0, 0] : [0, 0, t];
        return (
          <group key={i} position={pos}>
            <mesh position={[0, 0.35, 0]} castShadow>
              <cylinderGeometry args={[0.035, 0.04, 0.7, 8]} />
              <meshStandardMaterial color={metal} metalness={0.85} roughness={0.3} />
            </mesh>
            {i < posts - 1 && (
              <mesh
                position={along === "x" ? [length / (posts - 1) / 2, 0.55, 0] : [0, 0.55, length / (posts - 1) / 2]}
                rotation={along === "x" ? [0, 0, Math.PI / 2] : [Math.PI / 2, 0, 0]}
              >
                <cylinderGeometry args={[0.02, 0.02, length / (posts - 1) * 0.9, 8]} />
                <meshStandardMaterial color={ropeColor} roughness={0.85} />
              </mesh>
            )}
          </group>
        );
      })}
    </group>
  );
}

function Bench({ position, fabric, metal, tufted }: { position: [number, number, number]; fabric: string; metal: string; tufted?: boolean }) {
  return (
    <group position={position}>
      <mesh position={[0, 0.42, 0]} castShadow>
        <boxGeometry args={[2.2, 0.18, 0.55]} />
        <meshStandardMaterial color={fabric} roughness={0.7} />
      </mesh>
      {tufted &&
        [-0.7, -0.25, 0.25, 0.7].map((x) => (
          <mesh key={x} position={[x, 0.52, 0]}>
            <sphereGeometry args={[0.04, 8, 8]} />
            <meshStandardMaterial color={fabric} roughness={0.65} />
          </mesh>
        ))}
      {[-0.95, 0.95].map((x) =>
        [-0.18, 0.18].map((z) => (
          <mesh key={`${x}-${z}`} position={[x, 0.2, z]} castShadow>
            <cylinderGeometry args={[0.035, 0.035, 0.4, 8]} />
            <meshStandardMaterial color={metal} metalness={0.8} roughness={0.3} />
          </mesh>
        )),
      )}
    </group>
  );
}

function Plant({ position, tall }: { position: [number, number, number]; tall?: boolean }) {
  const h = tall ? 1.6 : 1.1;
  return (
    <group position={position}>
      <mesh position={[0, 0.35, 0]} castShadow>
        <boxGeometry args={[0.35, 0.7, 0.35]} />
        <meshStandardMaterial color="#3a3a3a" roughness={0.7} />
      </mesh>
      <mesh position={[0, 0.7 + h / 2, 0]} castShadow>
        <coneGeometry args={[0.35, h, 7]} />
        <meshStandardMaterial color="#2f6b3a" roughness={0.85} />
      </mesh>
      <mesh position={[0.12, 0.9 + h * 0.45, 0.08]} castShadow>
        <coneGeometry args={[0.22, h * 0.7, 6]} />
        <meshStandardMaterial color="#3f8a4a" roughness={0.85} />
      </mesh>
    </group>
  );
}

function TwistedSculpture({ position, color }: { position: [number, number, number]; color: string }) {
  return (
    <group position={position}>
      <Pedestal position={[0, 0, 0]} height={0.9} />
      {[0, 0.35, 0.7].map((y, i) => (
        <mesh key={y} position={[0, 1.05 + y, 0]} rotation={[0.4, i * 0.9, 0.3]} castShadow>
          <torusGeometry args={[0.22, 0.05, 8, 16]} />
          <meshStandardMaterial color={color} metalness={0.55} roughness={0.35} />
        </mesh>
      ))}
    </group>
  );
}

function Bust({ position }: { position: [number, number, number] }) {
  return (
    <group position={position}>
      <Pedestal position={[0, 0, 0]} height={1.25} />
      <mesh position={[0, 1.55, 0]} castShadow>
        <sphereGeometry args={[0.22, 16, 16]} />
        <meshStandardMaterial color="#ece6dc" roughness={0.45} />
      </mesh>
      <mesh position={[0, 1.28, 0]} castShadow>
        <cylinderGeometry args={[0.12, 0.2, 0.35, 12]} />
        <meshStandardMaterial color="#ece6dc" roughness={0.45} />
      </mesh>
    </group>
  );
}

function WingedStatue({ position }: { position: [number, number, number] }) {
  return (
    <group position={position}>
      <Pedestal position={[0, 0, 0]} height={0.95} />
      <mesh position={[0, 1.55, 0]} castShadow>
        <capsuleGeometry args={[0.14, 0.55, 6, 10]} />
        <meshStandardMaterial color="#f2eee6" roughness={0.4} />
      </mesh>
      <mesh position={[0, 2.05, 0]} castShadow>
        <sphereGeometry args={[0.14, 12, 12]} />
        <meshStandardMaterial color="#f2eee6" roughness={0.4} />
      </mesh>
      <mesh position={[-0.28, 1.7, -0.05]} rotation={[0.2, 0, 0.6]} castShadow>
        <boxGeometry args={[0.45, 0.08, 0.22]} />
        <meshStandardMaterial color="#f2eee6" roughness={0.4} />
      </mesh>
      <mesh position={[0.28, 1.7, -0.05]} rotation={[0.2, 0, -0.6]} castShadow>
        <boxGeometry args={[0.45, 0.08, 0.22]} />
        <meshStandardMaterial color="#f2eee6" roughness={0.4} />
      </mesh>
    </group>
  );
}

function Archway({ theme, lit }: { theme: YearTheme; lit?: boolean }) {
  const width = theme.year === 2025 ? 1.7 : 1.55;
  const height = theme.year === 2025 ? 2.55 : 2.7;
  const z = ROOM_SIZE * 0.22;
  return (
    <group position={[0.02, 0, z]}>
      {/* Fake doorway cutout on the inner face of the left wall */}
      <mesh position={[0.07, height / 2, width / 2]}>
        <boxGeometry args={[0.04, height, width]} />
        <meshStandardMaterial color="#050505" />
      </mesh>
      <mesh position={[-0.12, height / 2, width / 2]}>
        <boxGeometry args={[0.2, height * 0.95, width * 0.9]} />
        <meshStandardMaterial color="#0c0c0c" />
      </mesh>
      {/* Side pillars */}
      <mesh position={[0.08, height / 2, 0]} castShadow>
        <boxGeometry args={[0.22, height, 0.22]} />
        <meshStandardMaterial color={theme.trim} metalness={0.65} roughness={0.32} />
      </mesh>
      <mesh position={[0.08, height / 2, width]} castShadow>
        <boxGeometry args={[0.22, height, 0.22]} />
        <meshStandardMaterial color={theme.trim} metalness={0.65} roughness={0.32} />
      </mesh>
      {/* Rounded header */}
      <mesh position={[0.08, height + 0.02, width / 2]} rotation={[0, 0, Math.PI / 2]}>
        <torusGeometry args={[width / 2, 0.11, 10, 24, Math.PI]} />
        <meshStandardMaterial color={theme.trim} metalness={0.7} roughness={0.28} />
      </mesh>
      {lit && (
        <mesh position={[0.14, height * 0.52, width / 2]}>
          <torusGeometry args={[width / 2 - 0.12, 0.025, 8, 24, Math.PI]} />
          <meshStandardMaterial color={theme.emissive} emissive={theme.emissive} emissiveIntensity={2.4} toneMapped={false} />
        </mesh>
      )}
      {theme.year === 2025 && (
        <mesh position={[0.14, height + 0.28, width / 2]}>
          <boxGeometry args={[0.06, 0.2, 1.05]} />
          <meshStandardMaterial color={theme.metal} metalness={0.75} roughness={0.28} />
        </mesh>
      )}
    </group>
  );
}

function Banner({ position, color }: { position: [number, number, number]; color: string }) {
  return (
    <group position={position}>
      <mesh position={[0, 0.05, 0]}>
        <cylinderGeometry args={[0.03, 0.03, 0.9, 8]} />
        <meshStandardMaterial color="#c9a227" metalness={0.8} roughness={0.3} />
      </mesh>
      <mesh position={[0, -0.85, 0]} castShadow>
        <boxGeometry args={[0.02, 1.5, 0.45]} />
        <meshStandardMaterial color={color} roughness={0.8} />
      </mesh>
    </group>
  );
}

function GlassCase({ position, tall }: { position: [number, number, number]; tall?: boolean }) {
  const h = tall ? 1.2 : 0.55;
  const w = tall ? 0.55 : 1.4;
  const d = tall ? 0.55 : 0.45;
  return (
    <group position={position}>
      {!tall && (
        <mesh position={[0, 0.2, 0]} castShadow>
          <boxGeometry args={[w + 0.08, 0.4, d + 0.08]} />
          <meshStandardMaterial color="#1a1a1a" roughness={0.5} />
        </mesh>
      )}
      <mesh position={[0, (tall ? 0.7 : 0.55) + h / 2, 0]} castShadow>
        <boxGeometry args={[w, h, d]} />
        <meshPhysicalMaterial color="#9ec9d8" transparent opacity={0.22} roughness={0.1} metalness={0.05} transmission={0.6} thickness={0.4} />
      </mesh>
      <mesh position={[0, (tall ? 0.7 : 0.55) + h / 2, 0]}>
        <boxGeometry args={[w * 0.7, h * 0.15, d * 0.35]} />
        <meshStandardMaterial color="#a67c52" metalness={0.7} roughness={0.35} />
      </mesh>
    </group>
  );
}

function SpotTrack({ along }: { along: "x" | "z" }) {
  const count = 4;
  return (
    <group>
      <mesh position={along === "x" ? [ROOM_SIZE / 2, WALL_HEIGHT - 0.15, 0.25] : [0.25, WALL_HEIGHT - 0.15, ROOM_SIZE / 2]}>
        <boxGeometry args={along === "x" ? [ROOM_SIZE * 0.85, 0.06, 0.08] : [0.08, 0.06, ROOM_SIZE * 0.85]} />
        <meshStandardMaterial color="#111" metalness={0.6} roughness={0.4} />
      </mesh>
      {Array.from({ length: count }, (_, i) => {
        const t = 0.18 + (i / (count - 1)) * 0.64;
        const x = along === "x" ? ROOM_SIZE * t : 0.35;
        const z = along === "z" ? ROOM_SIZE * t : 0.35;
        return (
          <group key={i} position={[x, WALL_HEIGHT - 0.35, z]}>
            <mesh rotation={[0.7, 0, 0]}>
              <cylinderGeometry args={[0.06, 0.09, 0.22, 10]} />
              <meshStandardMaterial color="#1a1a1a" metalness={0.5} roughness={0.4} />
            </mesh>
            <pointLight intensity={2.4} distance={5.5} color="#ffe0a3" position={[0, -0.35, 0.35]} />
          </group>
        );
      })}
    </group>
  );
}

function Sconce({ position }: { position: [number, number, number] }) {
  return (
    <group position={position}>
      <mesh>
        <boxGeometry args={[0.08, 0.55, 0.08]} />
        <meshStandardMaterial color="#c9a227" metalness={0.8} roughness={0.3} emissive="#ffcc80" emissiveIntensity={0.35} />
      </mesh>
      <pointLight intensity={1.4} distance={4.5} color="#ffcc80" />
    </group>
  );
}

export default function RoomProps({ theme, lite }: { theme: YearTheme; lite: boolean }) {
  const center: [number, number, number] = [ROOM_SIZE * 0.48, 0, ROOM_SIZE * 0.48];

  return (
    <group>
      <Archway theme={theme} lit={theme.year === 2026} />

      {(theme.year === 2024 || theme.year === 2026) && (
        <>
          <Pedestal position={[center[0], 0, center[2]]} height={0.95} />
          <Armillary position={[center[0], 1.35, center[2]]} color={theme.year === 2024 ? theme.frame : theme.metal} />
          {!lite && theme.year === 2024 && (
            <RopeRing center={[center[0], 0, center[2]]} radius={1.15} posts={6} ropeColor={theme.rope} metal={theme.metal} />
          )}
          {!lite && theme.year === 2026 && (
            <mesh position={[center[0], 0.02, center[2]]} rotation={[-Math.PI / 2, 0, 0]}>
              <ringGeometry args={[0.85, 0.95, 32]} />
              <meshStandardMaterial color={theme.emissive} emissive={theme.emissive} emissiveIntensity={1.8} toneMapped={false} />
            </mesh>
          )}
        </>
      )}

      {theme.year === 2025 && (
        <>
          <Bust position={[ROOM_SIZE * 0.42, 0, ROOM_SIZE * 0.42]} />
          {!lite && (
            <>
              <group position={[0.55, 0, ROOM_SIZE * 0.2]}>
                <WallRope length={ROOM_SIZE * 0.65} ropeColor={theme.rope} metal={theme.metal} along="z" />
              </group>
              <group position={[ROOM_SIZE * 0.2, 0, 0.55]}>
                <WallRope length={ROOM_SIZE * 0.65} ropeColor={theme.rope} metal={theme.metal} along="x" />
              </group>
            </>
          )}
        </>
      )}

      <Bench
        position={[ROOM_SIZE * 0.55, 0, ROOM_SIZE * 0.78]}
        fabric={theme.year === 2024 ? theme.fabric : "#151515"}
        metal={theme.metal}
        tufted={theme.year === 2024}
      />

      {!lite && theme.year === 2024 && (
        <>
          <TwistedSculpture position={[1.1, 0, ROOM_SIZE * 0.55]} color="#f5f0e8" />
          <WingedStatue position={[ROOM_SIZE * 0.82, 0, 1.2]} />
          <Plant position={[1.0, 0, ROOM_SIZE * 0.12]} />
          <Plant position={[ROOM_SIZE * 0.88, 0, ROOM_SIZE * 0.88]} />
          <Sconce position={[0.2, WALL_HEIGHT * 0.62, ROOM_SIZE * 0.62]} />
          <Sconce position={[ROOM_SIZE * 0.62, WALL_HEIGHT * 0.62, 0.2]} />
          <mesh position={[ROOM_SIZE * 0.48, WALL_HEIGHT - 0.35, ROOM_SIZE * 0.48]}>
            <sphereGeometry args={[0.18, 12, 12]} />
            <meshStandardMaterial color={theme.frame} metalness={0.85} roughness={0.25} emissive={theme.emissive} emissiveIntensity={0.5} />
          </mesh>
          <pointLight position={[ROOM_SIZE * 0.48, WALL_HEIGHT - 0.2, ROOM_SIZE * 0.48]} intensity={2.2} distance={8} color="#ffd7a0" />
        </>
      )}

      {!lite && theme.year === 2025 && (
        <>
          <TwistedSculpture position={[ROOM_SIZE * 0.85, 0, 1.15]} color="#f4f1ea" />
          <TwistedSculpture position={[ROOM_SIZE * 0.7, 0, ROOM_SIZE * 0.72]} color="#f4f1ea" />
          <Plant position={[0.9, 0, ROOM_SIZE * 0.15]} />
          <Banner position={[0.25, WALL_HEIGHT - 0.4, ROOM_SIZE * 0.75]} color={theme.fabric} />
          <Banner position={[ROOM_SIZE * 0.78, WALL_HEIGHT - 0.4, 0.25]} color={theme.fabric} />
          <SpotTrack along="x" />
          <SpotTrack along="z" />
        </>
      )}

      {!lite && theme.year === 2026 && (
        <>
          <TwistedSculpture position={[1.15, 0, ROOM_SIZE * 0.58]} color="#d8d8d8" />
          <TwistedSculpture position={[ROOM_SIZE * 0.88, 0, 1.2]} color="#d8d8d8" />
          <GlassCase position={[ROOM_SIZE * 0.62, 0, 1.05]} />
          <GlassCase position={[1.35, 0, ROOM_SIZE * 0.72]} tall />
          <Plant position={[0.95, 0, ROOM_SIZE * 0.18]} tall />
          <Plant position={[ROOM_SIZE * 0.18, 0, ROOM_SIZE * 0.85]} tall />
          <Plant position={[ROOM_SIZE * 0.9, 0, ROOM_SIZE * 0.9]} tall />
          <Sconce position={[0.18, WALL_HEIGHT * 0.55, ROOM_SIZE * 0.55]} />
          <Sconce position={[ROOM_SIZE * 0.55, WALL_HEIGHT * 0.55, 0.18]} />
          <SpotTrack along="x" />
        </>
      )}

      {lite && (
        <>
          <Plant position={[1.0, 0, ROOM_SIZE * 0.15]} />
          {(theme.year === 2024 || theme.year === 2026) && (
            <pointLight position={[ROOM_SIZE * 0.5, WALL_HEIGHT - 0.4, ROOM_SIZE * 0.5]} intensity={1.8} distance={7} color="#ffd7a0" />
          )}
        </>
      )}
    </group>
  );
}
