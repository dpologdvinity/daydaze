// A background doll for club crowds, dancing or idling (a standing one mills
// about her spot, useWander). It uses the same doll as the player, which drops
// to its low-poly body at a distance.
import type { DanceMoveId } from "../../../game/dance/moves.ts";
import { crowdColdId } from "../../../game/health/cold.ts";
import { bodyOf, type Look, type Mood } from "../../../game/avatar/look.ts";
import type { RoomId } from "../../../game/rooms.ts";
import { Doll, type WalkState } from "../../avatar/Doll.tsx";
import { ColdNpc } from "../../world/ColdNpc.tsx";
import { useWander } from "../../world/useWander.ts";
import { useCrowdMove } from "./useCrowdMove.ts";

/**
 * A background figure: the full 3D doll, dancing, idling or standing about.
 * Far from the
 * camera the doll drops to its low-poly body, so a club crowd costs a few
 * draw calls each. Once a cheap stand-in for the 60-call toon doll; the props
 * stay so every crowd scene keeps working.
 */
export function CrowdFigure({
  look,
  dance = false,
  move,
  floor,
  seed = 0,
  mood = "idle",
  hold,
  cold = true,
  walk,
}: {
  look: Look;
  /** Dances to the style of `floor`'s venue (see `useCrowdMove`). */
  dance?: boolean | undefined;
  /** The move to loop (a dance or an emote such as "clap"); it dances when set. */
  move?: DanceMoveId | undefined;
  /** The venue whose floor she dances on: with no `move`, she follows its style. */
  floor?: RoomId | undefined;
  /** Varies her idle, her wander path and her cold; any number. */
  seed?: number | undefined;
  /** A still mood for a figure that neither dances nor moves, such as "sit". */
  mood?: Mood | undefined;
  /** A held pose (STILL_CLIPS id) for the pose and sit moods. */
  hold?: string | undefined;
  /** Joins the cold sim (off when a TalkingNpc already registers her). */
  cold?: boolean | undefined;
  /** A walk state owned by a parent that moves her (TalkingNpc); she then
   * doesn't wander on her own. */
  walk?: { current: WalkState } | undefined;
}) {
  const own = useCrowdMove(dance ? floor : undefined, seed);
  const shown = move ?? own;
  // a standing patron mills about her spot
  const standing = !dance && !move && mood === "idle" && hold === undefined;
  const wander = useWander(seed, MILL_RADIUS, standing && !walk);
  return (
    <group ref={wander.group}>
      <Doll
        look={look}
        mood={dance || move ? "dance" : mood}
        dance={shown}
        hold={hold}
        seed={seed}
        walk={walk ?? wander.walk}
        scriptedNpcMotion
      />
      {cold && (
        <ColdNpc
          id={crowdColdId(floor ?? "room", seed, [
            look.skin,
            look.hairStyle,
            look.outfit,
          ])}
          female={bodyOf(look) !== "masculine"}
          seed={seed}
        />
      )}
    </group>
  );
}

/** How far a standing patron strays from her spot, in meters (read by
 * `CrowdFigure` at render time, so its place below the component is fine). */
const MILL_RADIUS = 0.6;
