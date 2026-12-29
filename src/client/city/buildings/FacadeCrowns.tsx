// The Meshy crowns over the walk-in storefronts' doors (game/city/buildings/
// facadeCrowns.ts): a shaped fascia piece on the facade above each shop sign.
// A crown is drawn only while the player is within reach of it (nearer on the
// low tier), so the street keeps its draw-call budget until the player walks
// up to the shop, and each one sits in its own AssetSlot: a model that fails to
// load leaves the facade as it was.
import { useFrame } from "@react-three/fiber";
import { useRef, useState, type JSX } from "react";
import { PLACED_CROWNS } from "../../../game/city/buildings/facadeCrowns.ts";
import { meshyDir } from "../../../game/city/street/meshyModels.ts";
import { AssetSlot } from "../../rooms/shared/AssetBoundary.tsx";
import { PropSet } from "../../rooms/shared/Prop.tsx";
import type { Player } from "../../world/PlayerController.tsx";
import { useDetail } from "../../world/quality.ts";

/** How far (meters) the player may be from a crown's door to draw it: `low` on the low detail tier, `other` otherwise. */
const REACH = { low: 60, other: 140 } as const;
/** Frames between checks: a walk covers well under a meter between them. */
const CHECK_EVERY = 12;
/** The crowns' enamel is metallic and goes black without an environment map. */
const METALNESS = 0.1;
/** One placement for the instanced draw: the group already carries the pose. */
const AT = [[0, 0, 0, 0]] as const;

/**
 * Draws the crown over each walk-in storefront near the player. Only crowns
 * within `REACH` are instanced; the check runs every `CHECK_EVERY` frames.
 */
export function FacadeCrowns({ player }: { player: Player }): JSX.Element {
  const reach = useDetail() === "low" ? REACH.low : REACH.other;
  // which crowns are drawn: bit i is PLACED_CROWNS[i] (a mask, so the check
  // allocates nothing; a street has far fewer than 31 crowns)
  const [near, setNear] = useState(0);
  const frame = useRef(0);
  useFrame(() => {
    if (frame.current++ % CHECK_EVERY) return;
    let next = 0;
    for (let i = 0; i < PLACED_CROWNS.length; i++) {
      const [x, , z] = PLACED_CROWNS[i]?.pose.position ?? [Infinity, 0, 0];
      if (Math.hypot(player.pos.x - x, player.pos.z - z) <= reach)
        next |= 1 << i;
    }
    if (next !== near) setNear(next);
  });
  return (
    <>
      {PLACED_CROWNS.map(({ crown, pose }, i) =>
        near & (1 << i) ? (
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
        ) : null,
      )}
    </>
  );
}
