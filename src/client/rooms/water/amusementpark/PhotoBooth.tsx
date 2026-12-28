// The midway's retro instant-photo attraction and its walk-up interaction.
import { Html } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useCallback, useEffect, useRef } from "react";
import * as THREE from "three";
import {
  BOOTH_APPROACH,
  BOOTH_AT,
  BOOTH_DEPTH,
  BOOTH_WIDTH,
  nearBooth,
} from "../../../../game/avatar/photoBooth.ts";
import { areaOf } from "../../../../game/area.ts";
import { ROOMS } from "../../../../game/rooms.ts";
import type { Vec2 } from "../../../../game/core/walk.ts";
import {
  boothProximity,
  leaveBoothRoom,
  tickBooth,
} from "../../../net/photoBooth.ts";
import { booth, openBooth } from "../../../net/photoBoothStore.ts";
import { walkTo, type Player } from "../../../world/PlayerController.tsx";
import { MARQUEE, NeonText } from "../../shared/Neon.tsx";
import { Prop } from "../../shared/Prop.tsx";
import { AssetSlot } from "../../shared/AssetBoundary.tsx";

function Box({
  size,
  at,
  color,
  metalness = 0,
}: {
  size: [number, number, number];
  at: [number, number, number];
  color: string;
  metalness?: number;
}) {
  return (
    <mesh position={at}>
      <boxGeometry args={size} />
      <meshStandardMaterial
        color={color}
        metalness={metalness}
        roughness={0.6}
      />
    </mesh>
  );
}

// Smooth pleats share one geometry and one material, including the close view.
const curtain = new THREE.PlaneGeometry(2.85, 2.6, 104, 12);
const points = curtain.getAttribute("position");
for (let i = 0; i < points.count; i++) {
  const x = points.getX(i);
  const y = points.getY(i);
  points.setZ(i, Math.cos(x * 30 + Math.sin(y * 2) * 0.12) * 0.065);
}
curtain.computeVertexNormals();
const velvet = new THREE.MeshStandardMaterial({
  color: "#a33b5d",
  roughness: 0.94,
});

/** The scalloped velvet wall is also used in the isolated portrait stage. */
export function BoothBackdrop() {
  return (
    <group>
      <Box size={[2.9, 2.65, 0.1]} at={[0, 1.325, -0.95]} color="#63244c" />
      <mesh
        geometry={curtain}
        material={velvet}
        position={[0, 1.3, -0.85]}
        dispose={null}
      />
      <Box size={[2.46, 0.18, 0.64]} at={[0, 0.48, -0.51]} color="#e7b16c" />
      <Box size={[2.32, 0.16, 0.61]} at={[0, 0.65, -0.51]} color="#4d163a" />
    </group>
  );
}

export function PhotoBooth({ player }: { player: Player }) {
  const pending = useRef<Vec2 | null>(null);
  const { visit } = booth.use();
  const lastVisit = useRef(visit);
  useFrame(() => {
    const { x, z } = player.pos;
    const near = nearBooth(x, z) && !player.seat;
    boothProximity(near);
    if (!pending.current) return;
    if (Math.hypot(x - BOOTH_APPROACH[0], z - BOOTH_APPROACH[1]) < 0.55) {
      pending.current = null;
      openBooth();
    } else if (player.walk.target !== pending.current) pending.current = null;
  });
  useEffect(() => {
    boothProximity(nearBooth(player.pos.x, player.pos.z) && !player.seat);
    const timer = window.setInterval(() => tickBooth(Date.now()), 500);
    return () => {
      window.clearInterval(timer);
      leaveBoothRoom();
    };
  }, [player]);
  const approach = useCallback(() => {
    if (nearBooth(player.pos.x, player.pos.z) && !player.seat) {
      // An explicit walk-up interaction may arrive before the next proximity frame.
      boothProximity(true);
      openBooth();
      return;
    }
    walkTo(player, areaOf(ROOMS["amusement-park"]), BOOTH_APPROACH);
    pending.current = player.walk.target;
  }, [player]);
  useEffect(() => {
    if (lastVisit.current === visit) return;
    lastVisit.current = visit;
    approach();
  }, [visit, approach]);
  return (
    <group
      position={[BOOTH_AT[0], 0, BOOTH_AT[1]]}
      rotation-y={Math.PI / 2}
      name="photo-booth"
    >
      <BoothBackdrop />
      <Box
        size={[BOOTH_WIDTH, 0.12, BOOTH_DEPTH]}
        at={[0, 0.06, 0]}
        color="#232331"
      />
      <Box
        size={[BOOTH_WIDTH, 0.28, BOOTH_DEPTH]}
        at={[0, 2.68, 0]}
        color="#a72a60"
      />
      <Box size={[2.7, 0.52, 0.14]} at={[0, 2.54, 1.06]} color="#33202c" />
      <Box
        size={[2.82, 0.06, 0.16]}
        at={[0, 2.83, 1.07]}
        color="#e7b16c"
        metalness={0.5}
      />
      <Box
        size={[2.82, 0.06, 0.16]}
        at={[0, 2.26, 1.07]}
        color="#e7b16c"
        metalness={0.5}
      />
      <NeonText
        position={[0, 2.55, 1.14]}
        text="PHOTO BOOTH"
        color="#ffd2a6"
        font={MARQUEE}
        width={2.55}
      />
      <Box size={[0.16, 2.48, 2]} at={[-1.4, 1.24, 0]} color="#b03a66" />
      <Box size={[0.13, 2.48, 1.6]} at={[1.4, 1.24, -0.22]} color="#b03a66" />
      <Box
        size={[0.11, 2.2, 0.11]}
        at={[-1.3, 1.15, 1.06]}
        color="#e6be83"
        metalness={0.5}
      />
      <Box
        size={[0.11, 2.2, 0.11]}
        at={[1.3, 1.15, 1.06]}
        color="#e6be83"
        metalness={0.5}
      />
      <Box size={[0.52, 1.08, 0.42]} at={[1.02, 0.54, 0.82]} color="#f1b68a" />
      <Box size={[0.43, 0.14, 0.045]} at={[1.02, 0.66, 1.06]} color="#261d2b" />
      <Box
        size={[0.19, 0.08, 0.05]}
        at={[1.02, 0.93, 1.06]}
        color="#55434a"
        metalness={0.7}
      />
      <Box size={[0.42, 0.035, 0.35]} at={[1.02, 0.55, 1.17]} color="#e6be83" />
      <Box
        size={[0.05, 0.51, 0.05]}
        at={[1.02, 1.31, 0.82]}
        color="#302c34"
        metalness={0.55}
      />
      <AssetSlot
        fallback={
          <group position={[1.02, 1.55, 0.82]} rotation-y={-2.5}>
            <Box size={[0.48, 0.32, 0.36]} at={[0, 0.16, 0]} color="#302c34" />
            <Box
              size={[0.2, 0.12, 0.05]}
              at={[0, 0.36, 0.06]}
              color="#e7b16c"
            />
            <mesh position={[0, 0.16, 0.2]} rotation-x={Math.PI / 2}>
              <cylinderGeometry args={[0.105, 0.105, 0.08, 24]} />
              <meshStandardMaterial color="#151515" metalness={0.4} />
            </mesh>
          </group>
        }
      >
        <Prop
          dir="fair"
          model="instant-camera"
          width={0.48}
          depth={0.43}
          height={0.45}
          position={[1.02, 1.55, 0.82]}
          yaw={-2.5}
        />
      </AssetSlot>
      <Html position={[0, 1.1, 1.27]} center zIndexRange={[3, 0]}>
        <button type="button" className="ride-sign" onClick={approach}>
          Photo booth
        </button>
      </Html>
    </group>
  );
}
