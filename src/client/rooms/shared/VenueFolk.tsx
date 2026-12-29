// The silent background people of a venue (game/social/venueFolk.ts): each a doll
// with an everyday routine, standing or seated, dressed from the street wardrobe.
// Unlike `VenuePeople`, they do not talk or take taps.

import { isServiceId } from "../../../game/city/crowd/schedules.ts";
import { useServiceStatus } from "../../city/weather/daylight.ts";
import { useFrame } from "@react-three/fiber";
import { useMemo, useState, type JSX } from "react";
import { ambientLook } from "../../../game/city/crowd/streetLook.ts";
import type { RoomId } from "../../../game/rooms.ts";
import {
  folkHoldAt,
  VENUE_FOLK,
  type Folk,
} from "../../../game/social/venueFolk.ts";
import { useReducedMotion } from "../../motion.ts";
import { Doll } from "../../avatar/Doll.tsx";

/** A sitting doll's hips hang this far above her origin (see Diners). */
const SIT_DROP = 0.48;

/**
 * One background person. A seated one (`folk.seat` is the seat height in
 * meters) is lowered by `SIT_DROP` so she sits on it; her held pose follows
 * her routine over time (`folkHoldAt`), or stays fixed under reduced motion.
 */
function Person({ folk }: { folk: Folk }): JSX.Element {
  const calm = useReducedMotion();
  const [hold, setHold] = useState<string | undefined>(folk.hold);
  useFrame(({ clock }) => {
    const next = calm ? folk.hold : folkHoldAt(folk, clock.elapsedTime);
    if (next !== hold) setHold(next);
  });
  const look = useMemo(
    () => folk.look ?? ambientLook(folk.seed),
    [folk.look, folk.seed],
  );
  return (
    <group
      position={[
        folk.at[0],
        folk.seat === undefined ? 0 : folk.seat - SIT_DROP,
        folk.at[1],
      ]}
      rotation-y={folk.rot}
    >
      <Doll
        look={look}
        mood={folk.seat !== undefined ? "sit" : hold ? "pose" : "idle"}
        hold={hold}
        seed={folk.seed}
      />
    </group>
  );
}

/** The `VENUE_FOLK` people of `room`, or nothing while the venue is closed. */
export function VenueFolk({ room }: { room: RoomId }): JSX.Element {
  const closed = useServiceStatus(isServiceId(room) ? room : null);
  if (closed) return <></>;
  return (
    <>
      {(VENUE_FOLK[room] ?? []).map((folk) => (
        <Person key={folk.seed} folk={folk} />
      ))}
    </>
  );
}
