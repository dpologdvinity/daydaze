// Glitter Gloves Boxing: a walk-in training gym. The ring, gloves and heavy
// bags are downloaded, credited assets, fitted to the city's ground floor.
// Mounted by the room switch in `src/client/rooms/`; the bout rules are in
// `src/game/fight/boxingGym.ts` and the opponent is `../../fight/`. Frame: the
// gym is 13.4 x 11.4 m (x +-6.7, z +-5.7, +x east, +z south).
import { Suspense, useMemo } from "react";
import { BOXING_OPPONENT } from "../../../game/fight/boxingGym.ts";
import { FightOpponent } from "../../fight/FightOpponent.tsx";
import { Floor, type PickHandler } from "../shared/Floor.tsx";
import { DetailSet } from "../shared/DetailSet.tsx";
import { ShopSet } from "../real/ShopSet.tsx";
import { useEmbedded } from "../shared/embedded.ts";
import { PortalPads } from "../shared/PortalPads.tsx";
import { Kit } from "../shops/food/real/kit.ts";
import { wallFrame } from "../real/bar.ts";
import { wallShell, dropCeiling } from "../real/civic.ts";
import { ROOMS } from "../../../game/rooms.ts";

/** Heavy bag spots [x, y, z, yaw], two per side wall, outside the ring; the
 * east pair is turned half a turn so both pairs face the ring. */
const BAGS = [
  [-5.5, 0, -3, 0],
  [-5.5, 0, 0, 0],
  [5.5, 0, -3, Math.PI],
  [5.5, 0, 0, Math.PI],
] as const;

/** The boxing gym. Embedded in the city (`useEmbedded`) it shares the city's
 * sky, lights and walls and builds only its own furnishings; standalone it
 * adds a shell, background and portal pads. `onPick` is the floor-click
 * handler. */
export function BoxingGym({ onPick }: { onPick: PickHandler }) {
  const embedded = useEmbedded();
  const shell = useMemo(() => {
    // the city already supplies walls and ceiling when embedded
    if (embedded) return null;
    const kit = new Kit();
    // room box in meters: half width, back and front wall z, wall height
    const dims = { halfX: 6.7, backZ: -5.7, frontZ: 5.7, height: 4.6 };
    wallShell(kit, wallFrame(dims.halfX, dims.backZ), dims, {
      wall: "#4c5271",
      wainscot: "#282b37",
      rail: "#e77c96",
      base: "#171a29",
    });
    dropCeiling(kit, dims, "#d4d6e0", "#777b8c");
    return kit.build();
  }, [embedded]);
  return (
    <>
      {!embedded && (
        <>
          <color attach="background" args={["#171a29"]} />
          <hemisphereLight args={["#fff0e5", "#4c5271", 2]} />
        </>
      )}
      {shell && <primitive object={shell} />}
      <Floor
        width={13.4}
        depth={11.4}
        center={[0, 0]}
        color="#282b37"
        texture={{ id: "rubber_tiles", scale: 1 }}
        roughness={0.88}
        onPick={onPick}
      />
      <ShopSet
        dir="boxing"
        model="boxing-ring"
        width={6.8}
        depth={6.8}
        height={3}
        // The imported platform is 0.875 m tall. Recess the base so its
        // mat is just above the same floor the fighters walk on.
        at={[[0, -0.86, 0, 0]]}
      />
      <DetailSet
        dir="boxing"
        model="punching-bag"
        width={1.2}
        depth={1.2}
        height={2.1}
        at={BAGS}
      />
      {/* a pair of gloves resting on the benches (top at y 0.55) (x +-5.5, z 2) */}
      <DetailSet
        dir="boxing"
        model="boxing-gloves"
        width={0.22}
        depth={0.22}
        height={0.28}
        at={[
          [5.4, 0.58, 2, 0],
          [5.7, 0.58, 2, Math.PI],
        ]}
      />
      {/* benches against the side walls, just south of the bags */}
      <ShopSet
        dir="shops"
        model="painted_wooden_bench"
        width={1.4}
        depth={0.5}
        height={0.55}
        at={[
          [5.5, 0, 2, Math.PI / 2],
          [-5.5, 0, 2, Math.PI / 2],
        ]}
      />
      <Suspense fallback={null}>
        {/* index -1: the gym's one fixed opponent, not a city fighter */}
        <FightOpponent index={-1} at={BOXING_OPPONENT} boxing />
      </Suspense>
      {!embedded && <PortalPads room={ROOMS["boxing-gym"]} color="#e77c96" />}
    </>
  );
}
