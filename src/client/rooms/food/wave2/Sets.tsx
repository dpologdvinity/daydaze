// Instanced model sets for the second wave of real food interiors (ramen shop,
// belt sushi, bistro, patisserie). `FoodSet` (food/real/FoodSet.tsx) loads the
// Poly Haven models under public/models/food/; `PropsSet` loads the CC0
// Quaternius restaurant models under public/models/props/. Both draw each
// material of a model as one instanced mesh, and a failed load shows nothing
// so the room carries on without that prop.

import { Suspense, type ComponentProps, type JSX } from "react";
import { AssetBoundary } from "../../shared/AssetBoundary.tsx";
import { PropSet } from "../../shared/Prop.tsx";

type Props = Omit<ComponentProps<typeof PropSet>, "dir" | "allParts">;

/** Instanced copies of a model in public/models/props/; `at` is [x, y, z, yaw]. */
export function PropsSet(props: Props): JSX.Element {
  return (
    <AssetBoundary>
      <Suspense fallback={null}>
        <PropSet {...props} allParts />
      </Suspense>
    </AssetBoundary>
  );
}
