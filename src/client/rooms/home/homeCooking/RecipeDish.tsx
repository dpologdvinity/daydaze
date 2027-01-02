// A completed home recipe, using the source geometry at close range: the dish
// model (and a plate for some) from `public/models/food/`, in three detail
// levels chosen by distance (`useStaticAssetDetail`). Shown by
// `CookingDisplay.tsx` on the player's counter.
import { useThree } from "@react-three/fiber";
import { useEffect } from "react";
import type { HomeRecipeId } from "../../../../game/hobbies/cooking.ts";
import type { StaticAssetDetail } from "../../../../game/graphics.ts";
import { AssetSlot } from "../../shared/AssetBoundary.tsx";
import { Prop } from "../../shared/Prop.tsx";
import { useStaticAssetDetail } from "../../shared/useStaticAssetDetail.ts";

/** Per recipe: the dish's footprint width in meters and whether it sits on a
 * separate plate model (the others are served in their own bowl). */
const DISHES: Record<HomeRecipeId, { width: number; plate: boolean }> = {
  practice: { width: 0.16, plate: true },
  "tomato-salad": { width: 0.28, plate: false },
  "carrot-soup": { width: 0.24, plate: false },
  "pepper-flatbread": { width: 0.27, plate: true },
  "strawberry-tart": { width: 0.25, plate: true },
  "roast-vegetables": { width: 0.28, plate: false },
  "garden-salsa": { width: 0.24, plate: false },
};

/** One detail level of the dish (and its plate), standing on y = 0. Publishes
 * `data-plated-recipe-<recipe>-<detail>` on the canvas for browser tests. */
function DishModel({
  recipe,
  detail,
}: {
  recipe: HomeRecipeId;
  detail: StaticAssetDetail;
}) {
  const canvas = useThree((state) => state.gl.domElement);
  useEffect(() => {
    const attribute = `data-plated-recipe-${recipe}-${detail}`;
    canvas.setAttribute(attribute, "true");
    return () => canvas.removeAttribute(attribute);
  }, [canvas, recipe, detail]);
  const { width, plate } = DISHES[recipe];
  return (
    <>
      {plate && (
        <Prop
          model={`cooking-dish-plate-${detail}`}
          dir="food"
          width={0.32}
          depth={0.32}
          height={0.055}
        />
      )}
      <group position={[0, plate ? 0.021 : 0, 0]}>
        <Prop
          model={`cooking-dish-${recipe}-${detail}`}
          dir="food"
          width={width}
          depth={width}
          height={recipe === "carrot-soup" ? 0.24 : 0.18}
        />
      </group>
    </>
  );
}

/** A plain plate shown while a dish model loads or if it fails. */
function DishFallback() {
  return (
    <mesh position={[0, 0.009, 0]}>
      <cylinderGeometry args={[0.13, 0.125, 0.018, 24]} />
      <meshStandardMaterial color="#eee7d8" roughness={0.75} />
    </mesh>
  );
}

/** The finished `recipe` dish at the origin of its group. Starts on the plain
 * plate, then the low model, then better ones as the camera nears. */
export function RecipeDish({ recipe }: { recipe: HomeRecipeId }) {
  const { group, detail } = useStaticAssetDetail();
  const invalidate = useThree((state) => state.invalidate);
  useEffect(() => invalidate(), [detail, invalidate, recipe]);
  return (
    <group ref={group}>
      <AssetSlot
        key={`${recipe}-${detail}`}
        fallback={
          detail === "low" ? (
            <DishFallback />
          ) : (
            <AssetSlot fallback={<DishFallback />}>
              <DishModel recipe={recipe} detail="low" />
            </AssetSlot>
          )
        }
      >
        <DishModel recipe={recipe} detail={detail} />
      </AssetSlot>
    </group>
  );
}
