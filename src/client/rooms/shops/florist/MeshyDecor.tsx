// Petal & Stem's Meshy decor: the Night-Bloom Fan on the wrapping counter. It is
// optional: AssetSlot lets the shop carry on if the model fails to load.
import {
  COUNTER_TOP,
  FAN,
} from "../../../../game/venues/dining/floristShop.ts";
import { meshyDir } from "../../../../game/city/street/meshyModels.ts";
import { AssetSlot } from "../../shared/AssetBoundary.tsx";
import { Prop } from "../../shared/Prop.tsx";

/** The fan standing on the counter's butcher-block top, facing the shop. */
export function CounterFan() {
  const [x, z] = FAN.at;
  return (
    <AssetSlot>
      <Prop
        model="petal-parlor-botanical-fan"
        dir={meshyDir("petal-parlor-botanical-fan")}
        width={FAN.width}
        depth={FAN.depth}
        height={FAN.height}
        position={[x, COUNTER_TOP + 0.015, z]}
      />
    </AssetSlot>
  );
}
