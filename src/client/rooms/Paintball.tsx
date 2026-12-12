// Splat City paintball scene: inflatable bunkers on a sand field inside a
// 5 m safety net, with the staging area beside it (./paintball/build.ts). Gameplay reuses the laser tag Rivals and Beams with the paintball
// session; the room ticks it each frame and leaves the game on unmount.

import { useFrame } from "@react-three/fiber";
import { Suspense, useEffect, useMemo, type JSX } from "react";
import * as THREE from "three";
import { BUNKERS, PAINT_ARENA } from "../../game/paintball.ts";
import { ROOMS } from "../../game/rooms.ts";
import type { Player } from "../world/PlayerController.tsx";
import { Beams, Rivals } from "./LaserTag.tsx";
import { paintball } from "./lasertag/session.ts";
import { disposeGroup } from "./food/real/kit.ts";
import { buildPaintball } from "./paintball/build.ts";
import { distantSkyline, WINDOWS } from "./real/outdoor.ts";
import { RoofSky } from "./real/RoofSky.tsx";
import { ShopSet } from "./real/ShopSet.tsx";
import { Batch } from "./shared/batch.ts";
import { Floor, type PickHandler } from "./shared/Floor.tsx";
import { MARQUEE, NeonText } from "./shared/Neon.tsx";
import { PortalPads } from "./shared/PortalPads.tsx";

const { x0, x1, z0, z1 } = PAINT_ARENA;
const W = x1 - x0;
const D = z1 - z0;

const BUNKERS_MATS = ["#e63946", "#2e7dff", "#ffd84f", "#2fbf71"].map(
  (color) =>
    new THREE.MeshStandardMaterial({ color, roughness: 0.35, metalness: 0.05 }),
);

function useShell() {
  return useMemo(() => {
    const b = new Batch();
    // inflatable bunkers: snakes are long rounded tubes, cans are drums,
    // temples are squat pyramids
    BUNKERS.forEach((c, i) => {
      const w = c.x1 - c.x0;
      const d = c.z1 - c.z0;
      const cx = (c.x0 + c.x1) / 2;
      const cz = (c.z0 + c.z1) / 2;
      const mat = BUNKERS_MATS[i % BUNKERS_MATS.length];
      if (!mat) return;
      if (c.shape === "snake") {
        b.add(new THREE.CapsuleGeometry(0.42, w - 0.84, 6, 12), mat, {
          position: [cx, 0.42, cz],
          rotation: [0, 0, Math.PI / 2],
          scale: [1, 1, d / 0.84],
        });
      } else if (c.shape === "can") {
        b.add(new THREE.CylinderGeometry(w / 2, w / 2, 1.6, 20), mat, {
          position: [cx, 0.8, cz],
        });
      } else {
        b.add(new THREE.ConeGeometry(w * 0.7, 1.7, 4), mat, {
          position: [cx, 0.85, cz],
          rotation: [0, Math.PI / 4, 0],
        });
      }
    });
    return b.build();
  }, []);
}

/**
 * Splat City, indoor speedball in the old pawn shop on the avenue: a field
 * of inflatable snakes, cans and temples under flood lights, corrugated walls
 * and old paint everywhere. Gear up from the panel; five rivals lean out of
 * their bunkers to shoot.
 */
export function Paintball({
  onPick,
  player,
}: {
  onPick: PickHandler;
  player: Player;
}): JSX.Element {
  const shell = useShell();
  const fitout = useMemo(buildPaintball, []);
  useEffect(() => () => disposeGroup(fitout), [fitout]);
  const skyline = useMemo(
    () => distantSkyline(-0.3, { near: 110, far: 220, low: 18, high: 70 }),
    [],
  );
  useEffect(() => () => skyline.dispose(), [skyline]);
  useEffect(() => () => paintball.leave(), []);
  useFrame((_, dt) => {
    paintball.you.at = [player.pos.x, player.pos.z];
    paintball.tick(Math.min(dt, 0.5));
  });
  return (
    <>
      <RoofSky
        skyline={skyline}
        windows={WINDOWS}
        streetY={-0.3}
        fog={[70, 260]}
        fill={0.9}
        sun={2.6}
      />
      <Floor
        width={W}
        depth={D}
        center={[0, (z0 + z1) / 2]}
        color="#ecdcb4"
        texture={{ id: "park_sand", scale: 0.4 }}
        matte
        roughness={0.95}
        onPick={onPick}
      />
      <primitive object={fitout} />
      <ShopSet
        model="plastic_crate_02"
        width={0.5}
        depth={0.4}
        height={0.25}
        at={[
          [x1 + 2.4, 0, -0.6, 0.2],
          [x1 + 2.4, 0.25, -0.6, -0.1],
          [x1 + 3.2, 0, -0.5, 0],
        ]}
      />
      <ShopSet
        model="painted_wooden_bench"
        width={1.5}
        depth={0.6}
        height={0.95}
        at={[
          [x1 + 1.7, 0, 3.8, -Math.PI / 2],
          [x1 + 1.7, 0, 5.6, -Math.PI / 2],
          [x1 + 1.7, 0, -5.2, -Math.PI / 2],
        ]}
      />
      <PortalPads room={ROOMS.paintball} color="#ff8a3d" />
      <primitive object={shell} />
      <Suspense fallback={null}>
        <Rivals game={paintball} glow={false} />
      </Suspense>
      <Beams game={paintball} player={player} />
      <NeonText
        text="SPLAT CITY"
        color="#ff8a3d"
        font={MARQUEE}
        width={5}
        k={3}
        position={[0, 4.4, z0 - 0.4]}
      />
    </>
  );
}
