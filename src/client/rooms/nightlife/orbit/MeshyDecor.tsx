// Orbit 9's Meshy decor: the Amethyst Ring lounge island in the lounge's open
// corner and the Copper Europa orrery pendant hung from the ceiling over it.
// Each is optional: AssetSlot (shared/AssetBoundary.tsx) lets the room carry
// on if a model fails, and the island falls back to a plain slab (Footings) so
// its walk blocker is never invisible. Placement, scale and the blocker come
// from src/game/venues/nightlife/orbit.ts. Mounted by ../Orbit.tsx.
import {
  ISLAND_BLOCKER,
  LOUNGE_ISLAND,
  ORRERY_SCALE,
} from "../../../../game/venues/nightlife/orbit.ts";
import { meshyDir } from "../../../../game/city/street/meshyModels.ts";
import { AssetSlot } from "../../shared/AssetBoundary.tsx";
import { Footings } from "../../shared/Footings.tsx";
import { Prop } from "../../shared/Prop.tsx";
import { CEILING_Y } from "./build.ts";

/** The island's footprint as a list, stable across renders (Footings memoizes on it). */
const ISLAND_FOOTINGS = [ISLAND_BLOCKER];

/** The pendant model's unscaled height in meters, from the top of its stem to the lowest ring. */
const ORRERY_HEIGHT = 1.35;

/**
 * The lounge island (a 4 x 4 x 1.1 m fit, then scaled by LOUNGE_ISLAND.scale)
 * and the orrery above it, hung so the top of its stem meets the ceiling at
 * CEILING_Y (from ./build.ts).
 */
export function OrbitMeshyDecor() {
  const [x, z] = LOUNGE_ISLAND.at;
  return (
    <>
      <AssetSlot
        fallback={
          <Footings polygons={ISLAND_FOOTINGS} height={0.45} color="#2b1d3d" />
        }
      >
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
