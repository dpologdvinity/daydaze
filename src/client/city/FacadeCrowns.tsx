// The Meshy crowns over the walk-in storefronts' doors (game/city/
// facadeCrowns.ts): a shaped fascia piece on the facade above each shop sign.
// A crown is drawn only while the player is within reach of it (nearer on the
// low tier), so the street keeps its draw-call budget until she walks up to
// the shop, and each one sits in its own AssetSlot: a model that fails to
// load leaves the facade as it was.
import { useFrame } from "@react-three/fiber";
import { useRef, useState, type JSX } from "react";
import { PLACED_CROWNS } from "../../game/city/facadeCrowns.ts";
import { meshyDir } from "../../game/meshyModels.ts";
import { AssetSlot } from "../rooms/shared/AssetBoundary.tsx";
import { PropSet } from "../rooms/shared/Prop.tsx";
import type { Player } from "../world/PlayerController.tsx";
import { useQuality } from "../world/quality.ts";

/** How far (meters) the player is from a crown's door to draw it, per tier. */
const REACH = { low: 60, other: 140 } as const;
/** Frames between checks: a walk covers well under a meter between them. */
const CHECK_EVERY = 12;
/** The crowns' enamel is metallic and goes black without an environment map. */
const METALNESS = 0.1;
/** One placement for the instanced draw: the group already carries the pose. */
const AT = [[0, 0, 0, 0]] as const;

export function FacadeCrowns({ player }: { player: Player }): JSX.Element {
  const reach = useQuality() === "low" ? REACH.low : REACH.other;
  // which crowns are drawn, as indexes into PLACED_CROWNS
  const [near, setNear] = useState<readonly number[]>([]);
  const frame = useRef(0);
  useFrame(() => {
    if (frame.current++ % CHECK_EVERY) return;
    const next: number[] = [];
    PLACED_CROWNS.forEach(({ pose }, i) => {
      const [x, , z] = pose.position;
      if (Math.hypot(player.pos.x - x, player.pos.z - z) <= reach) next.push(i);
    });
    if (next.join() !== near.join()) setNear(next);
  });
  return (
    <>
      {near.map((i) => {
        const placed = PLACED_CROWNS[i];
        if (!placed) return null;
        const { crown, pose } = placed;
        return (
          <group
            key={crown.venue}
            name={`facade-crown-${crown.venue}`}
            position={[...pose.position]}
            rotation-y={pose.yaw}
          >
            <AssetSlot>
              <PropSet
                model={crown.model}
                dir={meshyDir(crown.model)}
                width={crown.width}
                depth={crown.depth}
                height={crown.height}
                at={AT}
                allParts
                metalness={METALNESS}
              />
            </AssetSlot>
          </group>
        );
      })}
    </>
  );
}
