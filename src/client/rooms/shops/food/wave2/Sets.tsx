// Instanced model sets for the second wave of real food interiors (ramen shop,
// belt sushi, bistro, patisserie). `FoodSet` (food/real/FoodSet.tsx) loads the
// Poly Haven models under public/models/food/; `PropsSet` loads the CC0
// Quaternius restaurant models under public/models/props/. Both draw each
// material of a model as one instanced mesh, and a failed load shows nothing
// so the room carries on without that prop. Part of the shops rooms (see
// ../../README.md); this file is the Quaternius counterpart of
// ../real/FoodSet.tsx.

import { type ComponentProps, type JSX } from "react";
import { AssetSlot } from "../../../shared/AssetBoundary.tsx";
import { PropSet } from "../../../shared/Prop.tsx";

/** `PropSet`'s props minus the two this wrapper handles itself. */
type Props = Omit<ComponentProps<typeof PropSet>, "dir" | "allParts">;

/**
 * Instanced copies of a model in public/models/props/; `at` is [x, y, z, yaw]
 * (yaw in radians, 0 faces +z south; y is where the base stands). A failed
 * load hides only these copies.
 */
export function PropsSet(props: Props): JSX.Element {
  return (
    <AssetSlot>
      <PropSet {...props} allParts />
    </AssetSlot>
  );
}
