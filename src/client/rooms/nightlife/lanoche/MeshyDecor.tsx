// La Noche's Meshy decor: the Jade Marigold proscenium framing the stage. It is
// optional: AssetBoundary lets the room carry on if the model fails to load.
import { meshyDir } from "../../../../game/city/street/meshyModels.ts";
import {
  PROSCENIUM,
  STAGE,
} from "../../../../game/venues/nightlife/laNoche.ts";
import { AssetSlot } from "../../shared/AssetBoundary.tsx";
import { Prop } from "../../shared/Prop.tsx";

/** The proscenium on the stage's front edge, its flame arch over the singer. */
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
