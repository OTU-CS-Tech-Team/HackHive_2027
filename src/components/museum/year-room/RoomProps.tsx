"use client";

import { Suspense } from "react";
import PropModel, { PROP } from "./PropModel";
import { ROOM_SIZE, WALL_HEIGHT, type YearTheme } from "./themes";

function SpotFixtures({ along }: { along: "x" | "z" }) {
  const count = 4;
  return (
    <group>
      <mesh position={along === "x" ? [ROOM_SIZE / 2, WALL_HEIGHT - 0.12, 0.22] : [0.22, WALL_HEIGHT - 0.12, ROOM_SIZE / 2]}>
        <boxGeometry args={along === "x" ? [ROOM_SIZE * 0.82, 0.05, 0.07] : [0.07, 0.05, ROOM_SIZE * 0.82]} />
        <meshStandardMaterial color="#151515" metalness={0.55} roughness={0.4} />
      </mesh>
      {Array.from({ length: count }, (_, i) => {
        const t = 0.2 + (i / (count - 1)) * 0.6;
        const x = along === "x" ? ROOM_SIZE * t : 0.32;
        const z = along === "z" ? ROOM_SIZE * t : 0.32;
        return (
          <group key={i} position={[x, WALL_HEIGHT - 0.28, z]}>
            <mesh rotation={[0.85, 0, 0]}>
              <cylinderGeometry args={[0.05, 0.08, 0.18, 10]} />
              <meshStandardMaterial color="#1a1a1a" metalness={0.45} roughness={0.4} />
            </mesh>
            <pointLight intensity={2.4} distance={5.8} color="#ffe0a3" position={[0, -0.25, 0.28]} />
          </group>
        );
      })}
    </group>
  );
}

function SoftArmillary({ color }: { color: string }) {
  return (
    <group>
      <mesh>
        <torusGeometry args={[0.42, 0.03, 12, 36]} />
        <meshStandardMaterial color={color} metalness={0.92} roughness={0.22} />
      </mesh>
      <mesh rotation={[1.1, 0.35, 0]}>
        <torusGeometry args={[0.42, 0.025, 12, 36]} />
        <meshStandardMaterial color={color} metalness={0.9} roughness={0.24} />
      </mesh>
      <mesh rotation={[0.25, 1.2, 0.4]}>
        <torusGeometry args={[0.34, 0.02, 10, 28]} />
        <meshStandardMaterial color={color} metalness={0.88} roughness={0.26} />
      </mesh>
      <mesh>
        <sphereGeometry args={[0.12, 18, 18]} />
        <meshStandardMaterial color={color} metalness={0.95} roughness={0.18} />
      </mesh>
    </group>
  );
}

function RoomPropsContent({ theme, lite }: { theme: YearTheme; lite: boolean }) {
  const cx = ROOM_SIZE * 0.5;
  const cz = ROOM_SIZE * 0.5;

  return (
    <group>
      {/* Door / arch on left wall, scaled to sit inside the diorama. */}
      {theme.year === 2025 ? (
        <PropModel src={PROP.doorway} position={[0.08, 0, ROOM_SIZE * 0.28]} rotation={[0, Math.PI / 2, 0]} scale={0.85} />
      ) : (
        <PropModel
          src={PROP.arch}
          position={[0.12, 0, ROOM_SIZE * 0.3]}
          rotation={[0, Math.PI / 2, 0]}
          scale={0.48}
          color={theme.year === 2026 ? "#6a5540" : "#8a8078"}
        />
      )}

      {/* Centrepiece */}
      {theme.year === 2024 && (
        <group position={[cx, 0, cz]}>
          <PropModel src={PROP.plinth} position={[0, 0, 0]} scale={1.05} color="#1a1a1a" />
          <group position={[0, 1.38, 0]}>
            <SoftArmillary color={theme.frame} />
          </group>
          <PropModel src={PROP.trophy} position={[0, 1.02, 0]} scale={0.32} />
          {!lite && (
            <>
              <PropModel src={PROP.rope} position={[0, 0, 0]} rotation={[0, 0.4, 0]} scale={1.15} />
              <PropModel src={PROP.rope} position={[0, 0, 0]} rotation={[0, 2.1, 0]} scale={1.15} />
              <PropModel src={PROP.rope} position={[0, 0, 0]} rotation={[0, 3.8, 0]} scale={1.15} />
            </>
          )}
        </group>
      )}

      {theme.year === 2025 && (
        <group position={[ROOM_SIZE * 0.42, 0, ROOM_SIZE * 0.42]}>
          <PropModel src={PROP.plinth} position={[0, 0, 0]} scale={1.1} color="#111" />
          <PropModel src={PROP.bust} position={[0, 1.05, 0]} scale={0.95} />
          {!lite && (
            <>
              <PropModel src={PROP.rope} position={[0.1, 0, -1.4]} rotation={[0, Math.PI / 2, 0]} scale={1.05} />
              <PropModel src={PROP.rope} position={[-1.35, 0, 0.15]} scale={1.05} />
            </>
          )}
        </group>
      )}

      {theme.year === 2026 && (
        <group position={[cx, 0, cz]}>
          <PropModel src={PROP.plinth} position={[0, 0, 0]} scale={1.0} color="#222" />
          <PropModel src={PROP.glassTall} position={[0, 0, 0]} scale={0.85} glass />
        </group>
      )}

      <PropModel
        src={PROP.bench}
        position={[ROOM_SIZE * 0.58, 0, ROOM_SIZE * 0.78]}
        rotation={[0, -0.35, 0]}
        scale={1.05}
        color={theme.year === 2024 ? theme.fabric : "#151515"}
      />

      {!lite && (
        <>
          <PropModel src={PROP.plant} position={[1.05, 0, ROOM_SIZE * 0.12]} scale={0.95} />
          <PropModel src={PROP.plant2} position={[ROOM_SIZE * 0.88, 0, ROOM_SIZE * 0.88]} scale={0.9} />
        </>
      )}
      {lite && <PropModel src={PROP.plant2} position={[1.05, 0, ROOM_SIZE * 0.15]} scale={0.85} />}

      {theme.year === 2024 && !lite && (
        <>
          <PropModel src={PROP.sculpture} position={[1.15, 0, ROOM_SIZE * 0.55]} scale={0.85} color="#f4f0e8" metalness={0.15} roughness={0.45} />
          <PropModel src={PROP.bust} position={[ROOM_SIZE * 0.82, 0, 1.15]} scale={0.9} />
          <PropModel src={PROP.sconce} position={[0.16, WALL_HEIGHT * 0.58, ROOM_SIZE * 0.58]} rotation={[0, Math.PI / 2, 0]} scale={1.1} />
          <PropModel src={PROP.sconce} position={[ROOM_SIZE * 0.58, WALL_HEIGHT * 0.58, 0.16]} scale={1.1} />
          <pointLight position={[0.28, WALL_HEIGHT * 0.55, ROOM_SIZE * 0.58]} intensity={1.4} distance={4} color="#ffd7a0" />
          <pointLight position={[ROOM_SIZE * 0.58, WALL_HEIGHT * 0.55, 0.28]} intensity={1.4} distance={4} color="#ffd7a0" />
          <PropModel src={PROP.lamp} position={[cx, WALL_HEIGHT - 0.55, cz]} scale={1.2} color={theme.frame} />
          <pointLight position={[cx, WALL_HEIGHT - 0.35, cz]} intensity={3.4} distance={10} color="#ffd7a0" />
          <SpotFixtures along="x" />
          <SpotFixtures along="z" />
        </>
      )}

      {theme.year === 2025 && !lite && (
        <>
          <PropModel src={PROP.sculpture} position={[ROOM_SIZE * 0.86, 0, 1.2]} scale={0.8} color="#f4f1ea" metalness={0.1} roughness={0.5} />
          <PropModel src={PROP.sculpture} position={[ROOM_SIZE * 0.72, 0, ROOM_SIZE * 0.74]} scale={0.7} color="#f4f1ea" metalness={0.1} roughness={0.5} />
          <PropModel src={PROP.banner} position={[0.28, WALL_HEIGHT - 0.15, ROOM_SIZE * 0.72]} rotation={[0, Math.PI / 2, 0]} scale={1.05} color={theme.fabric} />
          <PropModel src={PROP.banner} position={[ROOM_SIZE * 0.78, WALL_HEIGHT - 0.15, 0.28]} scale={1.05} color={theme.fabric} />
          <SpotFixtures along="x" />
          <SpotFixtures along="z" />
        </>
      )}

      {theme.year === 2026 && !lite && (
        <>
          <PropModel src={PROP.glassCase} position={[ROOM_SIZE * 0.68, 0, 1.15]} scale={1.1} glass />
          <PropModel src={PROP.glassCase} position={[1.25, 0, ROOM_SIZE * 0.62]} scale={1.0} glass />
          <PropModel src={PROP.plant} position={[ROOM_SIZE * 0.18, 0, ROOM_SIZE * 0.85]} scale={0.9} />
          <PropModel src={PROP.sconce} position={[0.16, WALL_HEIGHT * 0.55, ROOM_SIZE * 0.55]} rotation={[0, Math.PI / 2, 0]} scale={1} />
          <PropModel src={PROP.sconce} position={[ROOM_SIZE * 0.55, WALL_HEIGHT * 0.55, 0.16]} scale={1} />
          <SpotFixtures along="x" />
          <SpotFixtures along="z" />
          <pointLight position={[cx, WALL_HEIGHT - 0.35, cz]} intensity={2.2} distance={9} color="#ffd7a0" />
        </>
      )}

      {lite && theme.year === 2024 && (
        <>
          <PropModel src={PROP.lamp} position={[cx, WALL_HEIGHT - 0.55, cz]} scale={1.05} color={theme.frame} />
          <PropModel src={PROP.sconce} position={[0.16, WALL_HEIGHT * 0.58, ROOM_SIZE * 0.55]} rotation={[0, Math.PI / 2, 0]} scale={1} />
          <PropModel src={PROP.sconce} position={[ROOM_SIZE * 0.55, WALL_HEIGHT * 0.58, 0.16]} scale={1} />
          <pointLight position={[cx, WALL_HEIGHT - 0.35, cz]} intensity={3} distance={9} color="#ffd7a0" />
        </>
      )}
      {lite && theme.year === 2026 && (
        <>
          <PropModel src={PROP.glassCase} position={[ROOM_SIZE * 0.7, 0, 1.2]} scale={0.95} glass />
          <pointLight position={[cx, WALL_HEIGHT - 0.4, cz]} intensity={2.4} distance={9} color="#ffd7a0" />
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
