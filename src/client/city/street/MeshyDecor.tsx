// The Meshy decor placed in the city streets (the `DECOR` table in
// game/city/street/meshyDecor.ts): the East District streets' canopy, awning,
// moon gate and finial, skyline roof crowns, finials, facade bay and frieze,
// the Museo's sundial and more. A piece is drawn only while the player is
// within its reach (nearer on the low tier), so the street keeps its draw-call budget until she walks up to it,
// and each sits in its own AssetSlot: a model that fails to load leaves the
// street as it was (a piece with a solid footprint shows its plain footing in
// the meantime, so no obstacle is ever invisible).
import { useFrame } from "@react-three/fiber";
import { useRef, useState, type JSX } from "react";
import { DECOR, sizeOf } from "../../../game/city/street/meshyDecor.ts";
import { meshyDir } from "../../../game/city/street/meshyModels.ts";
import { AssetSlot } from "../../rooms/shared/AssetBoundary.tsx";
import { Footings } from "../../rooms/shared/Footings.tsx";
import { Prop } from "../../rooms/shared/Prop.tsx";
import type { Player } from "../../world/PlayerController.tsx";
import { useDetail } from "../../world/quality.ts";

/** Frames between distance checks: a walk covers well under a meter between them (about 12 frames at 60 fps). */
const CHECK_EVERY = 12;
/** The models' glazed metal goes black without an environment map: keep a trace. */
const METALNESS = 0.1;

/** The decor pieces currently within reach, each a sized model prop; at most 31 pieces (bit mask). */
export function MeshyDecor({ player }: { player: Player }): JSX.Element {
  const tier = useDetail() === "low" ? "low" : "high";
  // which pieces are drawn: bit i is DECOR[i] (a mask, so the check allocates
  // nothing; the street has far fewer than 31 pieces)
  const [near, setNear] = useState(0);
  const frame = useRef(0);
  useFrame(() => {
    if (frame.current++ % CHECK_EVERY) return;
    let next = 0;
    for (let i = 0; i < DECOR.length; i++) {
      const piece = DECOR[i];
      if (!piece) continue;
      const [x, , z] = piece.position;
      if (Math.hypot(player.pos.x - x, player.pos.z - z) <= piece.reach[tier])
        next |= 1 << i;
    }
    if (next !== near) setNear(next);
  });
  return (
    <>
      {DECOR.map((piece, i) => {
        if (!(near & (1 << i))) return null;
        const [width, height, depth] = sizeOf(piece);
        return (
          <AssetSlot
            key={piece.id}
            fallback={
              piece.blockers.length > 0 ? (
                <Footings polygons={piece.blockers} />
              ) : null
            }
          >
            <Prop
              name={`meshy-decor-${piece.id}`}
              model={piece.model}
              dir={meshyDir(piece.model)}
              width={width}
              height={height}
              depth={depth}
              position={[...piece.position]}
              yaw={piece.yaw}
              metalness={METALNESS}
              glow={piece.glow}
            />
          </AssetSlot>
        );
      })}
    </>
  );
}
