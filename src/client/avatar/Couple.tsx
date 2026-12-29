// Two dolls dancing one move as a couple: a lead and a follow placed either
// side of a center point by coupleSpots.

import type { ThreeElements } from "@react-three/fiber";
import { coupleSpots } from "../../game/dance/couple.ts";
import type { DanceMoveId } from "../../game/dance/moves.ts";
import type { Look } from "../../game/avatar/look.ts";
import { Doll } from "./Doll.tsx";

type CoupleProps = {
  /** Either partner: a player's look or an NPC's. */
  a: Look;
  b: Look;
  /** Ground point between the two partners. */
  center: [number, number];
  /** Direction the pair faces, as a yaw in radians. */
  facing: number;
  /** Meters between the two partners. */
  gap?: number;
  move: DanceMoveId;
} & Omit<ThreeElements["group"], "children">;

/** Two dolls dancing a move together, facing each other with an offset pose. */
// Seeds 1 and 2 give the partners different idle variation; the lead and
// follow roles pick each doll's half of the shared move.
export function Couple({
  a,
  b,
  center,
  facing,
  gap = 0.8,
  move,
  ...rest
}: CoupleProps) {
  const [lead, follow] = coupleSpots(center, facing, gap);
  return (
    <group {...rest}>
      <Doll
        look={a}
        mood="dance"
        dance={move}
        couple="lead"
        seed={1}
        position={[lead.at[0], 0, lead.at[1]]}
        rotation-y={lead.yaw}
      />
      <Doll
        look={b}
        mood="dance"
        dance={move}
        couple="follow"
        seed={2}
        position={[follow.at[0], 0, follow.at[1]]}
        rotation-y={follow.yaw}
      />
    </group>
  );
}
