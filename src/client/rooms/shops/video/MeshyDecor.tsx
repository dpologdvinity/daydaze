// Rewind Video's Meshy decor: the Laserdisc Crescent capping a gondola's south
// end. It is optional: AssetSlot lets the store carry on if the model fails.
// Used by ../VideoStore.tsx; placement is MOON_DISPLAY in
// src/game/venues/dining/videoStore.ts. Part of the shops rooms (see
// ../README.md).
import { meshyDir } from "../../../../game/city/street/meshyModels.ts";
import { MOON_DISPLAY } from "../../../../game/venues/dining/videoStore.ts";
import { AssetSlot } from "../../shared/AssetBoundary.tsx";
import { Prop } from "../../shared/Prop.tsx";

/** The display tower standing on its own base, its open shelves facing the door. */
export function MoonDisplay() {
  const {
    at: [x, z],
    scale,
  } = MOON_DISPLAY;
  return (
    <AssetSlot>
      <Prop
        model="rewind-video-moon-display"
        dir={meshyDir("rewind-video-moon-display")}
        width={1.041 * scale}
        depth={0.459 * scale}
        height={1.6 * scale}
        position={[x, 0, z]}
      />
    </AssetSlot>
  );
}
