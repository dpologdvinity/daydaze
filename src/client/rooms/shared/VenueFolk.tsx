// The silent background people of a venue (game/venueFolk.ts): each a doll
// held in a pose, standing or seated, wearing a look borrowed from the
// sidewalk walkers.

import { isServiceId } from "../../../game/city/schedules.ts";
import { useServiceStatus } from "../../city/daylight.ts";
import type { JSX } from "react";
import { PEDESTRIANS } from "../../../game/city/pedestrians.ts";
import { mix } from "../../../game/dance/idlePlan.ts";
import type { RoomId } from "../../../game/rooms.ts";
import { VENUE_FOLK, type Folk } from "../../../game/venueFolk.ts";
import { Doll } from "../../avatar/Doll.tsx";

/** A sitting doll's hips hang this far above her origin (see Diners). */
const SIT_DROP = 0.48;

export function VenueFolk({ room }: { room: RoomId }): JSX.Element {
  const closed = useServiceStatus(isServiceId(room) ? room : null);
  if (closed) return <></>;
  return (
    <>
      {(VENUE_FOLK[room] ?? []).map((f: Folk): JSX.Element | null => {
        const look = PEDESTRIANS[mix(f.seed, 40) % PEDESTRIANS.length]?.look;
        if (!look) return null;
        return (
          <group
            key={`${f.at}`}
            position={[
              f.at[0],
              f.seat === undefined ? 0 : f.seat - SIT_DROP,
              f.at[1],
            ]}
            rotation-y={f.rot}
          >
            <Doll
              look={look}
              mood={f.seat === undefined ? "pose" : "sit"}
              hold={f.hold}
              seed={f.seed}
            />
          </group>
        );
      })}
    </>
  );
}
