// Keepsakes on the Clay Day display shelf, including the player's glazed pot.
// Drawn by `../../activities/Pottery.tsx` (the Clay Day room); positions are
// that room's meters.
import { craftDesk } from "./craftDesk.ts";
import { HobbyProp } from "../../shared/HobbyProp.tsx";
import { PotMesh } from "../../activities/pottery/PotMesh.tsx";

/** The basket keepsake and, once the player owns a ceramic craft, her pot
 * (shrunk to 26 percent) on the shelf, 2.375 m up. */
export function CraftDisplay() {
  const { save } = craftDesk.use();
  const records = save?.crafts.records;
  const ceramic = records?.["collector-ceramic"] ?? records?.["clay-planter"];
  const pot = ceramic?.owned ? ceramic.pot : undefined;
  return (
    <>
      <HobbyProp
        model="basket"
        size={0.29}
        position={[0.2, 2.375, -4.85]}
        yaw={Math.PI / 2}
      />
      {pot && (
        <group position={[0.85, 2.375, -4.85]} scale={0.26}>
          <PotMesh clay={pot.clay} color={pot.glaze} />
        </group>
      )}
    </>
  );
}
