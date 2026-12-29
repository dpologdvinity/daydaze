// Splat City paintball scene: inflatable bunkers on a sand field inside a
// 5 m safety net, with the staging area beside it (./paintball/build.ts) and
// vinyl bunkers (./paintball/bunkers.ts). Gameplay reuses the laser tag Rivals
// and Beams with the paintball session; the room ticks it each frame and
// leaves the game on unmount. Session and rules: `./lasertag/session.ts`
// and `src/game/minigames/paintball.ts`; arena bounds are `PAINT_ARENA`
// (x0..x1 by z0..z1, +z south, the sign on the north wall).

import { useFrame } from "@react-three/fiber";
import { Suspense, useEffect, useMemo, type JSX } from "react";
import { PAINT_ARENA } from "../../../game/minigames/paintball.ts";
import { ROOMS } from "../../../game/rooms.ts";
import type { Player } from "../../world/PlayerController.tsx";
import { Beams, Rivals } from "./LaserTag.tsx";
import { paintball } from "./lasertag/session.ts";
import { disposeGroup } from "../shops/food/real/kit.ts";
import { buildBunkers } from "./paintball/bunkers.ts";
import { buildPaintball } from "./paintball/build.ts";
import { distantSkyline, WINDOWS } from "../real/outdoor.ts";
import { RoofSky } from "../real/RoofSky.tsx";
import { ShopSet } from "../real/ShopSet.tsx";
import { Floor, type PickHandler } from "../shared/Floor.tsx";
import { MARQUEE, NeonText } from "../shared/Neon.tsx";
import { PortalPads } from "../shared/PortalPads.tsx";

/** The playing field's bounds in meters, and its width (x) and depth (z). */
const { x0, x1, z0, z1 } = PAINT_ARENA;
const W = x1 - x0;
const D = z1 - z0;

/**
 * Splat City, indoor speedball in the old pawn shop on the avenue: a field
 * of inflatable vinyl snakes, cans and temples under flood lights, corrugated walls
 * and old paint everywhere. Gear up from the panel; five rivals lean out of
 * their bunkers to shoot. `onPick` is the floor-click handler; `player`
 * supplies the position the session aims rivals at.
 */
export function Paintball({
  onPick,
  player,
}: {
  onPick: PickHandler;
  player: Player;
}): JSX.Element {
  // the inflatable bunkers (built once, freed on unmount)
  const shell = useMemo(buildBunkers, []);
  useEffect(() => () => disposeGroup(shell), [shell]);
  // the staging area, nets and fit-out
  const fitout = useMemo(buildPaintball, []);
  useEffect(() => () => disposeGroup(fitout), [fitout]);
  const skyline = useMemo(
    () => distantSkyline(-0.3, { near: 110, far: 220, low: 18, high: 70 }),
    [],
  );
  useEffect(() => () => skyline.dispose(), [skyline]);
  // leaving the room ends any running game
  useEffect(() => () => paintball.leave(), []);
  useFrame((_, dt) => {
    // the dt cap keeps a stalled tab from simulating one huge step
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
      {/* staging area props, east of the field (x1 + 2.4 and beyond) */}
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
