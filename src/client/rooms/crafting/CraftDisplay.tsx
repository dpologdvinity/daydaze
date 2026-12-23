// Keepsakes on the Clay Day display shelf, including the player's glazed pot.
import { craftDesk } from "./craftDesk.ts";
import { Prop } from "../shared/Prop.tsx";
import { PotMesh } from "../pottery/PotMesh.tsx";

export function CraftDisplay() {
  const { save } = craftDesk.use();
  const records = save?.crafts.records;
  const ceramic = records?.["collector-ceramic"] ?? records?.["clay-planter"];
  const pot = ceramic?.owned ? ceramic.pot : undefined;
  return (
    <>
      <Prop
        model="wicker_basket_01"
        dir="food"
        width={0.36}
        depth={0.28}
        height={0.13}
        position={[-5.64, 2.8, 0.55]}
        yaw={Math.PI / 2}
      />
      {pot && (
        <group position={[-5.64, 2.8, 1.4]} scale={0.26}>
          <PotMesh clay={pot.clay} color={pot.glaze} />
        </group>
      )}
    </>
  );
}
