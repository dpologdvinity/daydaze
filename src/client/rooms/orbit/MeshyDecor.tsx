// Orbit 9's Meshy decor: the Amethyst Ring lounge island in the lounge's open
// corner and the Copper Europa orrery pendant hung from the ceiling over it.
// Each is optional: AssetBoundary lets the room carry on if a model fails.
import { LOUNGE_ISLAND, ORRERY_SCALE } from "../../../game/orbit.ts";
import { meshyDir } from "../../../game/meshyModels.ts";
import { AssetSlot } from "../shared/AssetBoundary.tsx";
import { Prop } from "../shared/Prop.tsx";
import { CEILING_Y } from "./build.ts";

/** The pendant model's height, from the top of its stem to the lowest ring. */
const ORRERY_HEIGHT = 1.35;

/** The lounge island and the orrery above it. */
export function OrbitMeshyDecor() {
  const [x, z] = LOUNGE_ISLAND.at;
  return (
    <>
      <AssetSlot>
        <Prop
          model="orbit-saturn-lounge-island"
          dir={meshyDir("orbit-saturn-lounge-island")}
          width={4}
          depth={4}
          height={1.1}
          // its gold rim reflects nothing without an environment map: lower the metal
          metalness={0.3}
          scale={LOUNGE_ISLAND.scale}
          position={[x, 0, z]}
        />
      </AssetSlot>
      <AssetSlot>
        <Prop
          model="orbit-orrery-pendant"
          dir={meshyDir("orbit-orrery-pendant")}
          width={1.2}
          depth={1.2}
          height={ORRERY_HEIGHT}
          scale={ORRERY_SCALE}
          position={[x, CEILING_Y - ORRERY_HEIGHT * ORRERY_SCALE, z]}
        />
      </AssetSlot>
    </>
  );
}
