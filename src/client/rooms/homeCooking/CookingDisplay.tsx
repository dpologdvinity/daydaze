// A cutting board and a scanned heirloom tomato on the player's table or
// kitchen counter while they use the portable cooking station.
import { useFrame } from "@react-three/fiber";
import { Suspense, useMemo, useRef, useState, type JSX } from "react";
import * as THREE from "three";
import { recipeIngredients } from "../../../game/cooking.ts";
import {
  staticAssetDetail,
  type StaticAssetDetail,
} from "../../../game/graphics.ts";
import { FURNITURE_CATALOG, type Furniture } from "../../../game/home/decor.ts";
import { centerOf } from "../../../game/seats.ts";
import { useQuality } from "../../world/quality.ts";
import { AssetBoundary } from "../shared/AssetBoundary.tsx";
import { Prop } from "../shared/Prop.tsx";
import { HobbyProp } from "../shared/HobbyProp.tsx";
import { cookingDisplay } from "./display.ts";
import { RecipeDish } from "./RecipeDish.tsx";

const TOMATO: Record<StaticAssetDetail, string> = {
  low: "cooking-tomato",
  medium: "cooking-tomato-medium",
  high: "cooking-tomato-high",
};

function Tomato(): JSX.Element {
  const group = useRef<THREE.Group>(null);
  const center = useMemo(() => new THREE.Vector3(), []);
  const quality = useQuality();
  const [detail, setDetail] = useState<StaticAssetDetail>("low");
  const active = useRef<StaticAssetDetail>("low");
  useFrame(({ camera }) => {
    if (!group.current) return;
    group.current.getWorldPosition(center);
    const next = staticAssetDetail(
      quality,
      camera.position.distanceToSquared(center),
    );
    if (next === active.current) return;
    active.current = next;
    setDetail(next);
  });
  const model = (name: string) => (
    <Prop model={name} dir="food" width={0.16} depth={0.1168} height={0.1355} />
  );
  return (
    <group ref={group} position={[-0.1, 0.075, 0]}>
      <Suspense
        fallback={<Suspense fallback={null}>{model(TOMATO.low)}</Suspense>}
      >
        {model(TOMATO[detail])}
      </Suspense>
    </group>
  );
}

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
      <AssetBoundary>
        <Suspense fallback={null}>
          <HobbyProp model="cutting-board" position={[-0.13, 0, 0]} />
          <HobbyProp model="pot" position={[0.24, 0, -0.13]} />
          <HobbyProp model="tea-cup" position={[0.24, 0, 0.18]} />
          {tomato && <Tomato />}
        </Suspense>
      </AssetBoundary>
    </group>
  );
}
