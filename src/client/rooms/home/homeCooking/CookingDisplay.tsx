// A cutting board, a pot, a cup and (for recipes that use one) a scanned
// heirloom tomato on the player's table or kitchen counter while they use the
// portable cooking station, and the plated dish once a run is accepted. State
// comes from `./display.ts`; nothing shows until the panel selects a recipe.
import type { JSX } from "react";
import { recipeIngredients } from "../../../../game/hobbies/cooking.ts";
import type { StaticAssetDetail } from "../../../../game/graphics.ts";
import {
  FURNITURE_CATALOG,
  type Furniture,
} from "../../../../game/home/decor.ts";
import { centerOf } from "../../../../game/seats.ts";
import { AssetSlot } from "../../shared/AssetBoundary.tsx";
import { Prop } from "../../shared/Prop.tsx";
import { HobbyProp } from "../../shared/HobbyProp.tsx";
import { useStaticAssetDetail } from "../../shared/useStaticAssetDetail.ts";
import { cookingDisplay } from "./display.ts";
import { RecipeDish } from "./RecipeDish.tsx";

/** The tomato model per detail level (files in `public/models/food/`). */
const TOMATO: Record<StaticAssetDetail, string> = {
  low: "cooking-tomato",
  medium: "cooking-tomato-medium",
  high: "cooking-tomato-high",
};

/** The tomato on the board: low model first, better ones as the camera nears. */
function Tomato(): JSX.Element {
  const { group, detail } = useStaticAssetDetail();
  const model = (name: string) => (
    <Prop model={name} dir="food" width={0.16} depth={0.1168} height={0.1355} />
  );
  return (
    <group ref={group} position={[-0.1, 0.075, 0]}>
      <AssetSlot
        key={detail}
        fallback={
          detail === "low" ? (
            <TomatoFallback />
          ) : (
            <AssetSlot fallback={<TomatoFallback />}>
              {model(TOMATO.low)}
            </AssetSlot>
          )
        }
      >
        {model(TOMATO[detail])}
      </AssetSlot>
    </group>
  );
}

/** A plain red ellipsoid while the tomato model loads. */
function TomatoFallback() {
  return (
    <mesh position={[0, 0.045, 0]} scale={[1, 0.8, 0.85]}>
      <sphereGeometry args={[0.065, 12, 8]} />
      <meshStandardMaterial color="#a22322" roughness={0.8} />
    </mesh>
  );
}

/**
 * Puts the cooking props on the first kitchen counter, else the first table,
 * in `furniture` (at its center, at the piece's top height); nothing when she
 * has neither or no recipe is selected. The props sit at fixed offsets in
 * world axes, whatever the piece's rotation.
 */
export function CookingDisplay({
  furniture,
}: {
  furniture: readonly Furniture[];
}): JSX.Element | null {
  const { recipe, plated } = cookingDisplay.use();
  const surface =
    furniture.find((piece) => piece.id === "kitchen-cabinet") ??
    furniture.find((piece) => piece.id === "table");
  if (!surface || !recipe) return null;
  const [x, z] = centerOf(surface);
  if (plated) {
    return (
      <group position={[x, FURNITURE_CATALOG[surface.id].height, z]}>
        <RecipeDish recipe={plated} />
      </group>
    );
  }
  const tomato = recipeIngredients(recipe).some(
    ([ingredient]) => ingredient === "tomato",
  );
  return (
    <group position={[x, FURNITURE_CATALOG[surface.id].height, z]}>
      <HobbyProp
        model="cutting-board"
        position={[-0.13, 0, 0]}
        fallback={
          <mesh position={[0, 0.012, 0]}>
            <boxGeometry args={[0.38, 0.024, 0.26]} />
            <meshStandardMaterial color="#936246" roughness={0.85} />
          </mesh>
        }
      />
      <HobbyProp
        model="pot"
        position={[0.24, 0, -0.13]}
        fallback={
          <mesh position={[0, 0.065, 0]}>
            <cylinderGeometry args={[0.13, 0.115, 0.13, 16]} />
            <meshStandardMaterial color="#383638" roughness={0.55} />
          </mesh>
        }
      />
      <HobbyProp
        model="tea-cup"
        position={[0.24, 0, 0.18]}
        fallback={
          <mesh position={[0, 0.042, 0]}>
            <cylinderGeometry args={[0.058, 0.04, 0.084, 12]} />
            <meshStandardMaterial color="#e9e3d4" roughness={0.65} />
          </mesh>
        }
      />
      {tomato && <Tomato />}
    </group>
  );
}
