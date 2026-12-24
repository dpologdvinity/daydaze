// A completed home recipe, using the source geometry at close range.
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import type { RecipeId } from "../../../game/cooking.ts";
import {
  staticAssetDetail,
  type StaticAssetDetail,
} from "../../../game/graphics.ts";
import { useQuality } from "../../world/quality.ts";
import { AssetSlot } from "../shared/AssetBoundary.tsx";
import { Prop } from "../shared/Prop.tsx";

const DISHES: Record<RecipeId, { width: number; plate: boolean }> = {
  practice: { width: 0.16, plate: true },
  "tomato-salad": { width: 0.28, plate: false },
  "carrot-soup": { width: 0.24, plate: false },
  "pepper-flatbread": { width: 0.27, plate: true },
  "strawberry-tart": { width: 0.25, plate: true },
  "roast-vegetables": { width: 0.28, plate: false },
  "garden-salsa": { width: 0.24, plate: false },
};

function DishModel({
  recipe,
  detail,
}: {
  recipe: RecipeId;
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

function DishFallback() {
  return (
    <mesh position={[0, 0.009, 0]}>
      <cylinderGeometry args={[0.13, 0.125, 0.018, 24]} />
      <meshStandardMaterial color="#eee7d8" roughness={0.75} />
    </mesh>
  );
}

export function RecipeDish({ recipe }: { recipe: RecipeId }) {
  const group = useRef<THREE.Group>(null);
  const center = useMemo(() => new THREE.Vector3(), []);
  const quality = useQuality();
  const invalidate = useThree((state) => state.invalidate);
  const [detail, setDetail] = useState<StaticAssetDetail>("low");
  const current = useRef<StaticAssetDetail>("low");
  useEffect(() => invalidate(), [detail, invalidate, quality, recipe]);
  useFrame(({ camera }) => {
    if (!group.current) return;
    group.current.getWorldPosition(center);
    const next = staticAssetDetail(
      quality,
      camera.position.distanceToSquared(center),
    );
    if (next === current.current) return;
    current.current = next;
    setDetail(next);
  });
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
