// Joins a batch of NPCs that share one mesh (instanced crowds, club queues) to
// the cold sim. The owner fills in each figure's live world position through
// `spotAt`; one frame callback registers the figures that are present in
// `mountedBystanders` and runs stepNpcCold for each, so every figure can be
// infected, healed, catch a cold from a germ cloud and sneeze or cough.
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import { mountedBystanders, type NpcSpot } from "./cold.ts";
import { newNpcColdTimer, stepNpcCold } from "./npcCold.ts";

/** A crowd figure's live position: written by the owner, read by ColdCrowd. */
export type CrowdSpot = NpcSpot & { y: number };

export function ColdCrowd({
  prefix,
  count,
  spotAt,
  female,
  indoor = false,
}: {
  /** Cold id prefix; figure i is `${prefix}-${i}`. */
  prefix: string;
  count: number;
  /** Writes figure i's world position into `out`; false while she is absent. */
  spotAt: (i: number, out: CrowdSpot) => boolean;
  /** Picks the female or male sneeze recording for figure i. */
  female: (i: number) => boolean;
  indoor?: boolean | undefined;
}): null {
  const figures = useMemo(
    () =>
      Array.from({ length: count }, (_, i) => ({
        id: `${prefix}-${i}`,
        spot: { x: 0, y: 0, z: 0, yaw: 0 } satisfies CrowdSpot,
        timer: newNpcColdTimer(),
        present: false,
      })),
    [prefix, count],
  );

  useEffect(
    () => () => {
      for (const f of figures)
        if (mountedBystanders.get(f.id) === f.spot)
          mountedBystanders.delete(f.id);
    },
    [figures],
  );

  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    for (let i = 0; i < figures.length; i++) {
      const f = figures[i];
      const here = spotAt(i, f.spot);
      if (here !== f.present) {
        f.present = here;
        if (here) mountedBystanders.set(f.id, f.spot);
        else if (mountedBystanders.get(f.id) === f.spot)
          mountedBystanders.delete(f.id);
      }
      if (!here) continue;
      const { x, y, z, yaw = 0 } = f.spot;
      stepNpcCold(f.id, x, y, z, yaw, female(i), i, indoor, t, f.timer);
    }
  });
  return null;
}
