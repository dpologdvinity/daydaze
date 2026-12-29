// Tap targets on the apartment's usable pieces (lights, the fridge, the oven,
// the sinks). A tap walks the player up to the piece; on arrival the use runs
// with a short clip. Same walk-then-act shape as the seats (world/Seats.tsx).
// The pieces and their approach points come from `src/game/home/uses.ts`; the
// in-memory state (what is off, the clip) is `./homeUses.ts`. Mounted by
// `Apartment.tsx`.
import { useFrame, type ThreeEvent } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import { areaOf } from "../../../game/area.ts";
import type { HomeSave } from "../../../game/home/home.ts";
import {
  MEALS,
  SNACKS,
  WASH_LINES,
  homeUses,
  pickFrom,
  pieceKey,
  walkProgress,
  type HomeUse,
} from "../../../game/home/uses.ts";
import { mayUse } from "../../../game/home/pieceUses.ts";
import { ROOMS } from "../../../game/rooms.ts";
import type { Vec2 } from "../../../game/core/walk.ts";
import { holdItem, showToast } from "../../food/store.ts";
import { homeVisit } from "../../net/home.ts";
import { onlineSession } from "../../net/session.ts";
import { walkTo, type Player } from "../../world/PlayerController.tsx";
import { flip, homeUse, nextCount, playClip } from "./homeUses.ts";
import { playApartmentCue } from "./apartmentAudio.ts";

/** The apartment's walkable area, for walking up to a piece. */
const AREA = areaOf(ROOMS.apartment);
/** How long each use's clip plays, seconds. */
const CLIP_SECONDS = { switch: 1, snack: 2, meal: 2.6, wash: 2 } as const;

/** Does a use: the effect, the toast and the clip. The piece is found again by
 * its key, so a layout that changed while she walked up never makes the use
 * act on another piece; a piece that is gone or moved does nothing. */
function perform(use: HomeUse, home: HomeSave, canvas: HTMLElement): void {
  if (!home.furniture.some((f) => pieceKey(f) === use.key)) return;
  // a light or screen is shared: online, the server flips it for everyone
  // inside and tells us back; offline it is just flipped here
  if (use.kind === "switch") {
    if (!onlineSession()?.sendUse(use.key)) flip(use.key);
    playApartmentCue("switch");
  } else if (use.kind === "snack") {
    const food = pickFrom(SNACKS, nextCount("snack"));
    holdItem(food);
    playApartmentCue("fridge");
    showToast(`${food.name}, cold from the fridge.`);
  } else if (use.kind === "meal") {
    const food = pickFrom(MEALS, nextCount("meal"));
    holdItem(food);
    playApartmentCue("oven");
    showToast(`${food.name}, hot out of the oven.`);
  } else showToast(pickFrom(WASH_LINES, nextCount("wash")));
  // read by tests: the use just done, and for a switch whether it ended on or off
  canvas.dataset.homeUse =
    use.kind === "switch"
      ? `switch:${use.key}:${homeUse.get().off.includes(use.key) ? "off" : "on"}`
      : `${use.kind}:${use.key}`;
  playClip(use.kind === "meal" ? "stir" : "interact", CLIP_SECONDS[use.kind]);
}

/**
 * An invisible tap box over each usable piece of `home`'s furniture (none when
 * a visitor is not allowed to use things: `mayUse`, from the owner's setting).
 * A tap walks `player` to the piece's approach point; when she arrives the use
 * runs, unless she was redirected on the way or the owner has since gone
 * look-only. Writes the use just done to the canvas's `data-home-use` for
 * tests.
 */
export function HomeUses({ player, home }: { player: Player; home: HomeSave }) {
  // a visitor may use things only when the owner's setting lets them
  const visitor = homeVisit.use().owner !== null;
  const allowed = mayUse(home, !visitor);
  const uses = useMemo(
    () => (allowed ? homeUses(home.furniture) : []),
    [allowed, home.furniture],
  );
  // the use she is walking up to and the spot she must end on (or null)
  const pending = useRef<{ use: HomeUse; goal: Vec2 } | null>(null);

  useFrame(({ gl }) => {
    const wait = pending.current;
    if (!wait) return;
    const { use, goal } = wait;
    const progress = walkProgress(goal, player.walk.pos, player.walk.target);
    if (progress === "walking") return;
    pending.current = null;
    // the owner may have gone look-only while she walked: nothing happens
    if (progress === "cancelled" || !allowed) return;
    perform(use, home, gl.domElement);
  });

  const tap = (use: HomeUse) => (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    walkTo(player, AREA, use.approach);
    const { target } = player.walk;
    pending.current = target ? { use, goal: [target[0], target[1]] } : null;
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
