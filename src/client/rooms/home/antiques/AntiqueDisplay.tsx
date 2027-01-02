// A selected restored keepsake on the existing apartment practice shelf. The
// real 3D finish derives from the receipt-backed craft journal, and is local to
// the owner's apartment. No extra floor blockers or lights are introduced.
import * as THREE from "three";
import {
  antiqueRecipe,
  type AntiqueId,
  type AntiqueFinish,
} from "../../../../game/hobbies/antiqueCatalog.ts";
import { restoredAntique } from "../../../../game/hobbies/antiqueWorkshop.ts";
import { accountHobby } from "../../../net/account.ts";
import { craftDesk } from "../crafting/craftDesk.ts";

const VASE_PROFILE = [
  new THREE.Vector2(0.03, 0),
  new THREE.Vector2(0.12, 0.02),
  new THREE.Vector2(0.17, 0.11),
  new THREE.Vector2(0.18, 0.28),
  new THREE.Vector2(0.11, 0.39),
  new THREE.Vector2(0.09, 0.46),
  new THREE.Vector2(0.115, 0.48),
  new THREE.Vector2(0.085, 0.48),
  new THREE.Vector2(0.065, 0.39),
  new THREE.Vector2(0.04, 0.03),
];

/** Original, inexpensive decorative forms, reflecting the two finishes. */
export function AntiqueModel({
  id,
  finish,
}: {
  id: AntiqueId;
  finish: AntiqueFinish;
}) {
  const polished = finish === "refinish";
  if (id === "box")
    return (
      <group>
        <mesh position={[0, 0.095, 0]}>
          <boxGeometry args={[0.52, 0.19, 0.32]} />
          <meshStandardMaterial
            color={polished ? "#60332c" : "#90643f"}
            roughness={polished ? 0.4 : 0.75}
          />
        </mesh>
        <mesh position={[0, 0.205, 0]}>
          <boxGeometry args={[0.55, 0.06, 0.35]} />
          <meshStandardMaterial
            color={polished ? "#8f4734" : "#c39556"}
            roughness={0.5}
          />
        </mesh>
        <mesh position={[0, 0.12, 0.168]}>
          <boxGeometry args={[0.075, 0.07, 0.015]} />
          <meshStandardMaterial color="#d6aa5a" metalness={0.65} />
        </mesh>
      </group>
    );
  if (id === "lamp")
    return (
      <group>
        <mesh position={[0, 0.035, 0]}>
          <cylinderGeometry args={[0.14, 0.16, 0.07, 12]} />
          <meshStandardMaterial
            color={polished ? "#e0b757" : "#806637"}
            metalness={0.65}
            roughness={polished ? 0.25 : 0.75}
          />
        </mesh>
        <mesh position={[0, 0.23, 0]}>
          <cylinderGeometry args={[0.024, 0.028, 0.35, 10]} />
          <meshStandardMaterial
            color={polished ? "#d9ac50" : "#997943"}
            metalness={0.55}
          />
        </mesh>
        <mesh position={[0, 0.45, 0]}>
          <cylinderGeometry args={[0.085, 0.19, 0.19, 12, 1, true]} />
          <meshStandardMaterial
            color="#e4d1aa"
            side={THREE.DoubleSide}
            roughness={0.95}
          />
        </mesh>
      </group>
    );
  return (
    <group>
      <mesh>
        <latheGeometry args={[VASE_PROFILE, 18]} />
        <meshStandardMaterial
          color={polished ? "#2a867a" : "#30678f"}
          roughness={0.3}
          metalness={0.05}
          side={THREE.DoubleSide}
        />
      </mesh>
      <mesh position={[0, 0.27, 0]} rotation-x={Math.PI / 2}>
        <torusGeometry args={[0.178, 0.012, 6, 18]} />
        <meshStandardMaterial color="#d7e6df" roughness={0.3} />
      </mesh>
    </group>
  );
}

export function AntiqueDisplay() {
  const { save } = craftDesk.use();
  const recipe = save?.antiqueJournal?.display;
  const display = antiqueRecipe(recipe);
  if (
    !save ||
    !recipe ||
    !display ||
    !restoredAntique(save.crafts, recipe, accountHobby(save))
  )
    return null;
  return (
    <group
      position={[3.4, 2.21, -2.2]}
      rotation-y={-0.4}
      name={`antique-display-${display.id}`}
    >
      <AntiqueModel id={display.id} finish={display.finish} />
    </group>
  );
}
