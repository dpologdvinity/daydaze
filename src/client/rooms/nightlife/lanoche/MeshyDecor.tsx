// La Noche's Meshy decor: the Jade Marigold proscenium framing the stage. It is
// optional: AssetSlot (shared/AssetBoundary.tsx) lets the room carry on if the
// model fails to load. Placement and scale come from PROSCENIUM in
// src/game/venues/nightlife/laNoche.ts, which also derives the blocker plinths
// from the same numbers. Mounted by ../LaNoche.tsx.
import { meshyDir } from "../../../../game/city/street/meshyModels.ts";
import {
  PROSCENIUM,
  STAGE,
} from "../../../../game/venues/nightlife/laNoche.ts";
import { AssetSlot } from "../../shared/AssetBoundary.tsx";
import { Prop } from "../../shared/Prop.tsx";

/**
 * The proscenium on the stage deck, its flame arch over the singer. The Prop
 * fits the model to 6 x 1.3 x 5.5 m, then PROSCENIUM.scale shrinks it (0.64)
 * so it clears the 4.4 m ceiling; its pivot is the middle of its base.
 */
export function NocheProscenium() {
  const [x, z] = PROSCENIUM.at;
  return (
    <AssetSlot>
      <Prop
        model="la-noche-marigold-proscenium"
        dir={meshyDir("la-noche-marigold-proscenium")}
        width={6}
        depth={1.3}
        height={5.5}
        scale={PROSCENIUM.scale}
        position={[x, STAGE.height, z]}
      />
    </AssetSlot>
  );
}
