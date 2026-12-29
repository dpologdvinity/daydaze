// Instanced copies of one of the Poly Haven models in public/models/food/
// (CC0, recorded in docs/assets.md): every material of the model is one
// instanced draw, fitted to a width, depth and height. A failed load shows
// nothing and the room carries on. Used by the food rooms in ../ and the
// shops that borrow their models (../../*.tsx); part of the shops rooms (see
// ../../README.md). It is `PropSet` with `dir="food"` and `allParts` fixed.

import { type ComponentProps, type JSX } from "react";
import { AssetSlot } from "../../../shared/AssetBoundary.tsx";
import { PropSet } from "../../../shared/Prop.tsx";

/** `PropSet`'s props minus the two this wrapper always sets. */
type Props = Omit<ComponentProps<typeof PropSet>, "dir" | "allParts">;

/**
 * Instanced copies of one food-folder model. `at` is [x, y, z, yaw] for each
 * copy (yaw in radians, 0 faces +z south); y is where its base stands. The
 * `AssetSlot` swallows a failed load so only these copies disappear.
 */
export function FoodSet(props: Props): JSX.Element {
  return (
    <AssetSlot>
      <PropSet {...props} dir="food" allParts />
    </AssetSlot>
  );
}
