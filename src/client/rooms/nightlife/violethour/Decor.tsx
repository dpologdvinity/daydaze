// The Violet Hour's decor as a component: the merged shell (see ./build.ts),
// the single warm neon over the banquette, and the Poly Haven models that
// cannot merge into a Kit: bar stools, the chandelier, wingback chairs, the
// console's vase and the plants. Mounted by ../VioletHour.tsx. Everything is
// room-local meters (+x east, +z south); the "sappy hour" neon hangs on the
// west wall facing east.

import { Suspense, useMemo } from "react";
import { Kit } from "../../shops/food/real/kit.ts";
import { NeonText, SCRIPT } from "../../shared/Neon.tsx";
import { Bottles, type ShelfRow } from "../../shared/Bottles.tsx";
import { Prop, PropSet } from "../../shared/Prop.tsx";
import { buildViolet } from "./build.ts";
import {
  BACK_Z,
  BAR_CENTER_X,
  BAR_LENGTH,
  BAR_Z,
  DANCE,
  HEIGHT,
  NOOK,
  STOOL_XS,
  WALL_X,
} from "./layout.ts";

// two tiers of bottles on the glass shelves (build.ts draws the shelves), along
// the back bar; y is shelf height in meters, z the row's room z
const ROWS: readonly ShelfRow[] = [1.6, 2.2].map((y) => ({
  x0: BAR_CENTER_X - BAR_LENGTH / 2 + 0.1,
  x1: BAR_CENTER_X + BAR_LENGTH / 2 - 0.1,
  y,
  z: BACK_Z + 0.3,
  count: 20,
}));

/**
 * The whole static room, built once, plus its models and its one neon: the
 * merged Kit, bar bottles (tier-aware labels), stools turned to face the bar
 * (yaw PI), a chandelier over the dance floor, two wingbacks turned toward
 * the nook, a console with a vase on the east wall and two plants.
 */
export function VioletShell() {
  const shell = useMemo(() => {
    const kit = new Kit();
    buildViolet(kit);
    return kit.build();
  }, []);
  return (
    <>
      <primitive object={shell} />
      <NeonText
        text="sappy hour"
        color="#ff8a5c"
        font={SCRIPT}
        width={1.9}
        k={2.6}
        position={[-WALL_X + 0.12, 2.75, 3.6]}
        rotation={[0, Math.PI / 2, 0]}
      />
      <Bottles rows={ROWS} seed={7} />
      <Suspense fallback={null}>
        <PropSet
          model="bar_chair_round_01"
          dir="food"
          width={0.45}
          depth={0.45}
          height={1.0}
          allParts
          shade="#c9a8d6"
          at={STOOL_XS.map((x) => [x, 0, BAR_Z + 0.65, Math.PI] as const)}
        />
        <Prop
          model="Chandelier_01"
          dir="nightlife"
          width={0.9}
          depth={0.9}
          height={0.85}
          position={[DANCE.x, HEIGHT - 0.8, DANCE.y]}
        />
        <PropSet
          model="ArmChair_01"
          dir="nightlife"
          shade="#7a4a8a"
          width={0.85}
          depth={0.85}
          height={1.0}
          allParts
          at={[
            [NOOK.x - 0.85, 0, NOOK.z - 1.05, 0.75],
            [NOOK.x - 0.85, 0, NOOK.z + 1.05, 2.4],
          ]}
        />
        <Prop
          model="ClassicConsole_01"
          dir="nightlife"
          width={1.3}
          depth={0.42}
          height={0.85}
          yaw={-Math.PI / 2}
          position={[WALL_X - 0.3, 0, -2]}
        />
        <Prop
          model="brass_vase_02"
          dir="nightlife"
          width={0.2}
          depth={0.2}
          height={0.4}
          position={[WALL_X - 0.3, 0.85, -2.35]}
        />
        <PropSet
          model="potted_plant_04"
          dir="food"
          width={0.7}
          depth={0.7}
          height={1.5}
          allParts
          at={[
            [5.4, 0, -5.3, 0],
            [5.45, 0, 5.0, 2],
          ]}
        />
      </Suspense>
    </>
  );
}
