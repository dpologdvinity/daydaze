// La Noche, the Latin club: a wine-plaster room with mirrored bays, a black
// ceiling rig in amber and magenta, a polished maple dance floor, a band on a
// raised stage under a neon name, a tiled bar of rum and mezcal with a lit
// bar-back, and bottle-service tables. The shell, stage, bar and tables are
// merged into one Kit (see ./lanoche/build.ts); the stools, chairs, pillows,
// pendants and chandelier are models. Positions come from
// src/game/venues/nightlife/laNoche.ts. Ordering a drink calls drink("cocktail"),
// which serves a mocktail below the 18+ tier; the bar brawl opponent only
// appears when the tier allows alcohol. Four real lights: a hemisphere fill
// and point lights for the stage, the dance floor and the bar.

import { Suspense, useMemo } from "react";
import {
  BAR,
  DANCE,
  STAGE,
  STOOL_X,
  STOOL_ZS,
  TABLE_SEATS,
} from "../../../game/venues/nightlife/laNoche.ts";
import { activeTier, allows } from "../../../game/core/age.ts";
import { BAR_OPPONENT } from "../../../game/fight/boxingGym.ts";
import { FightOpponent } from "../../fight/FightOpponent.tsx";
import { ROOMS } from "../../../game/rooms.ts";
import { drink } from "../../effects/drunk.ts";
import { Kit } from "../shops/food/real/kit.ts";
import { buildNoche, HEIGHT, IN_X, IN_Z } from "./lanoche/build.ts";
import { NocheProscenium } from "./lanoche/MeshyDecor.tsx";
import { LaNocheNpcs } from "./lanoche/Npcs.tsx";
import { MirrorBall } from "./pulse/Set.tsx";
import { Bottles, type ShelfRow } from "../shared/Bottles.tsx";
import { Floor, type PickHandler } from "../shared/Floor.tsx";
import { NeonText, SCRIPT } from "../shared/Neon.tsx";
import { PortalPads } from "../shared/PortalPads.tsx";
import { Prop, PropSet } from "../shared/Prop.tsx";

/** The club's signature orange: the neon name and the portal pads. */
const ORANGE = "#ff8a3d";

// rum and mezcal on two lit shelves over the bar, in the frame of <Bottles>:
// x runs along the east wall (room z), z out from it
const ROWS: readonly ShelfRow[] = [1.55, 2.15].map((y) => ({
  x0: BAR.z0 + 0.4,
  x1: BAR.z1 - 0.4,
  y,
  z: 0.14,
  count: 13,
}));
/** The caged pendants over the bar: z of each. */
const PENDANTS = [-1.6, 0, 1.6] as const;

/** The models: stools, chairs, banquette pillows, the chandelier, pendants. */
function Models() {
  // each chair turned to face the dance floor (facing is (sin yaw, cos yaw))
  const chairs = useMemo(
    () =>
      TABLE_SEATS.map(
        ([x, z]) => [x, 0, z, Math.atan2(DANCE[0] - x, DANCE[1] - z)] as const,
      ),
    [],
  );
  const stools = useMemo(
    () => STOOL_ZS.map((z) => [STOOL_X, 0, z, Math.PI / 2] as const),
    [],
  );
  return (
    <Suspense fallback={null}>
      <PropSet
        model="bar_chair_round_01"
        dir="food"
        width={0.45}
        depth={0.45}
        height={1.0}
        allParts
        at={stools}
      />
      <PropSet
        model="cafe-chair"
        width={0.48}
        depth={0.48}
        height={0.9}
        at={chairs}
      />
      <PropSet
        model="throw_pillows_01"
        dir="nightlife"
        width={0.42}
        depth={0.18}
        height={0.42}
        allParts
        at={[-1.9, -0.9, 1.1, 2.1].map(
          (z) => [-5.55, 0.6, z, Math.PI / 2] as const,
        )}
      />
      <Prop
        model="Chandelier_03"
        dir="nightlife"
        width={0.9}
        depth={0.9}
        height={0.8}
        position={[-4.4, HEIGHT - 0.8, 0.1]}
      />
      {PENDANTS.map((z) => (
        <Prop
          key={z}
          model="caged_hanging_light"
          dir="nightlife"
          width={0.3}
          depth={0.3}
          height={0.45}
          position={[4.7, HEIGHT - 1.3, z]}
        />
      ))}
    </Suspense>
  );
}

/**
 * La Noche, the Latin club beside the Velvet Room: wine plaster and a brass
 * rail, a band on a stage under the club's name in orange script, a maple
 * dance floor under a mirror ball, a tiled bar of rum and mezcal, candlelit
 * bottle-service tables. Salsa all night.
 */
export function LaNoche({ onPick }: { onPick: PickHandler }) {
  const set = useMemo(() => {
    const kit = new Kit();
    buildNoche(kit);
    return kit.build();
  }, []);
  return (
    <>
      <color attach="background" args={["#0e0406"]} />
      <fog attach="fog" args={["#1a0608", 12, 30]} />
      <hemisphereLight args={["#ffb07a", "#3a0a14", 0.3]} />
      <pointLight
        position={[0, 3.2, STAGE.z1 + 0.8]}
        color="#ff9a3a"
        intensity={5}
        distance={9}
      />
      <pointLight
        position={[DANCE[0], 3, DANCE[1] + 1.5]}
        color="#ff2f8a"
        intensity={3}
        distance={8}
      />
      <pointLight
        position={[4.4, 2.6, 0]}
        color="#ff9a3a"
        intensity={3}
        distance={6}
      />
      <Floor
        width={IN_X * 2}
        depth={13}
        center={[0, 0]}
        color="#6a5848"
        texture={{ id: "dark_wooden_planks", scale: 0.45 }}
        matte
        roughness={0.65}
        low={{ metalness: 0, roughness: 0.7 }}
        onPick={onPick}
      />
      <PortalPads room={ROOMS["la-noche"]} color={ORANGE} />
      <primitive object={set} />
      <group position={[IN_X, 0, 0]} rotation-y={-Math.PI / 2}>
        <Bottles rows={ROWS} seed={11} />
      </group>
      <Models />
      <NocheProscenium />
      <NeonText
        text="La Noche"
        color={ORANGE}
        font={SCRIPT}
        width={4.2}
        k={3.8}
        // raised above the proscenium's spire, which would hide the middle letters
        position={[0, 3.75, IN_Z + 0.16]}
      />
      <MirrorBall position={[DANCE[0], 3.0, DANCE[1]]} />
      {allows(activeTier(), "alcohol") && (
        <Suspense fallback={null}>
          <FightOpponent index={-2} at={BAR_OPPONENT} />
        </Suspense>
      )}
      <LaNocheNpcs onDrink={orderMojito} />
    </>
  );
}

// Default drink hook for the bartender (a "mojito" in the fiction; the buzz
// system only knows "cocktail"). Declared last, used at render time.
const orderMojito = () => drink("cocktail");
