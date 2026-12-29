// Instanced copies of a Poly Haven model (CC0, recorded in docs/assets.md) for
// the third-wave food rooms. Like food/real/FoodSet.tsx, but the folder is a
// prop, so a room can reuse a model another venue already ships (the shops'
// wall clock) instead of shipping a second copy. A failed load shows nothing
// and the room carries on. Part of the shops rooms (see ../../README.md).

import { type ComponentProps, type JSX } from "react";
import { AssetSlot } from "../../../shared/AssetBoundary.tsx";
import { PropSet } from "../../../shared/Prop.tsx";

/** `PropSet`'s props minus the two this wrapper handles, plus the model folder. */
type Props = Omit<ComponentProps<typeof PropSet>, "allParts" | "dir"> & {
  /** The folder under public/models/; "food" when absent. */
  folder?: "food" | "shops" | "nightlife";
};

/**
 * Instanced copies of one model. `at` is [x, y, z, yaw] for each copy (yaw in
 * radians, 0 faces +z south); y is where its base stands. A failed load hides
 * only these copies.
 */
export function ModelSet({ folder = "food", ...props }: Props): JSX.Element {
  return (
    <AssetSlot>
      <PropSet {...props} dir={folder} allParts />
    </AssetSlot>
  );
}
