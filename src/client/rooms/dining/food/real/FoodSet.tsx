// Instanced copies of one of the Poly Haven models in public/models/food/
// (CC0, recorded in docs/assets.md): every material of the model is one
// instanced draw, fitted to a width, depth and height. A failed load shows
// nothing and the room carries on.

import { type ComponentProps, type JSX } from "react";
import { AssetSlot } from "../../../shared/AssetBoundary.tsx";
import { PropSet } from "../../../shared/Prop.tsx";

type Props = Omit<ComponentProps<typeof PropSet>, "dir" | "allParts">;

/** `at` is [x, y, z, yaw] for each copy; y is where its base stands. */
export function FoodSet(props: Props): JSX.Element {
  return (
    <AssetSlot>
      <PropSet {...props} dir="food" allParts />
    </AssetSlot>
  );
}
