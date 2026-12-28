// Keepsakes on the Clay Day display shelf, including the player's glazed pot.
import { craftDesk } from "./craftDesk.ts";
import { HobbyProp } from "../../shared/HobbyProp.tsx";
import { PotMesh } from "../../activities/pottery/PotMesh.tsx";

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
