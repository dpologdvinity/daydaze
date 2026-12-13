// Instanced copies of a Poly Haven model (CC0, recorded in docs/assets.md) for
// the third-wave food rooms. Like food/real/FoodSet.tsx, but the folder is a
// prop, so a room can reuse a model another venue already ships (the shops'
// wall clock) instead of shipping a second copy. A failed load shows nothing
// and the room carries on.

import { Suspense, type ComponentProps, type JSX } from "react";
import { AssetBoundary } from "../../shared/AssetBoundary.tsx";
import { PropSet } from "../../shared/Prop.tsx";

type Props = Omit<ComponentProps<typeof PropSet>, "allParts" | "dir"> & {
  /** The folder under public/models/; "food" when absent. */
  folder?: "food" | "shops" | "nightlife";
};

/** `at` is [x, y, z, yaw] for each copy; y is where its base stands. */
export function ModelSet({ folder = "food", ...props }: Props): JSX.Element {
  return (
    <AssetBoundary>
      <Suspense fallback={null}>
        <PropSet {...props} dir={folder} allParts />
      </Suspense>
    </AssetBoundary>
  );
}
