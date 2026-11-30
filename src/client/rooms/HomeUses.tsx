// Tap targets on the apartment's usable pieces (lights, the fridge, the oven,
// the sinks). A tap walks the player up to the piece; on arrival the use runs
// with a short clip. Same walk-then-act shape as the seats (world/Seats.tsx).
import { useFrame, type ThreeEvent } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import { areaOf } from "../../game/area.ts";
import type { HomeSave } from "../../game/home/home.ts";
import {
  MEALS,
  SNACKS,
  WASH_LINES,
  homeUses,
  pickFrom,
  pieceKey,
  type HomeUse,
} from "../../game/home/uses.ts";
import { ROOMS } from "../../game/rooms.ts";
import { holdItem, showToast } from "../food/store.ts";
import { walkTo, type Player } from "../world/PlayerController.tsx";
import { flip, nextCount, playClip } from "./homeUses.ts";

const AREA = areaOf(ROOMS.apartment);
/** She counts as arrived within this many meters of the spot. */
const ARRIVE = 0.25;
/** How long each use's clip plays, seconds. */
const CLIP_SECONDS = { switch: 1, snack: 2, meal: 2.6, wash: 2 } as const;

/** Does a use: the effect, the toast and the clip. The piece is found again by
 * its key, so a layout that changed while she walked up never makes the use
 * act on another piece; a piece that is gone or moved does nothing. */
function perform(use: HomeUse, home: HomeSave): void {
  if (!home.furniture.some((f) => pieceKey(f) === use.key)) return;
  if (use.kind === "switch") flip(use.key);
  else if (use.kind === "snack") {
    const food = pickFrom(SNACKS, nextCount("snack"));
    holdItem(food);
    showToast(`${food.name}, cold from the fridge.`);
  } else if (use.kind === "meal") {
    const food = pickFrom(MEALS, nextCount("meal"));
    holdItem(food);
    showToast(`${food.name}, hot out of the oven.`);
  } else showToast(pickFrom(WASH_LINES, nextCount("wash")));
  playClip(use.kind === "meal" ? "stir" : "interact", CLIP_SECONDS[use.kind]);
}

export function HomeUses({ player, home }: { player: Player; home: HomeSave }) {
  const uses = useMemo(() => homeUses(home.furniture), [home.furniture]);
  const pending = useRef<HomeUse | null>(null);

  useFrame(() => {
    const use = pending.current;
    if (!use) return;
    // a different tap or a key took the player elsewhere: give up on the use
    const t = player.walk.target;
    if (
      t &&
      Math.hypot(t[0] - use.approach[0], t[1] - use.approach[1]) > 0.05
    ) {
      pending.current = null;
      return;
    }
    const [x, z] = player.walk.pos;
    if (Math.hypot(x - use.approach[0], z - use.approach[1]) > ARRIVE) return;
    pending.current = null;
    player.walk.target = null;
    perform(use, home);
  });

  const tap = (use: HomeUse) => (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    pending.current = use;
    walkTo(player, AREA, use.approach);
  };

  return (
    <>
      {uses.map((use) => (
        <mesh
          key={use.id}
          position={[use.at[0], use.y, use.at[1]]}
          onClick={tap(use)}
          name={use.id}
        >
          <boxGeometry args={[use.size.w, use.size.h, use.size.d]} />
          <meshBasicMaterial visible={false} />
        </mesh>
      ))}
    </>
  );
}
