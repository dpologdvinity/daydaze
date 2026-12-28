// Instanced copies of one of the Poly Haven models in public/models/shops/
// (CC0, recorded in docs/assets.md and src/game/core/credits.ts): every material of
// the model is one instanced draw, fitted to a width, depth and height. A
// failed load shows nothing and the room carries on.

import { type ComponentProps, type JSX } from "react";
import { AssetSlot } from "../shared/AssetBoundary.tsx";
import { PropSet } from "../shared/Prop.tsx";

type Props = Omit<ComponentProps<typeof PropSet>, "dir" | "allParts"> & {
  /** The folder under public/models; the shops' own by default. */
  dir?: string;
};

/** `at` is [x, y, z, yaw] for each copy; y is where its base stands. */
export function ShopSet({ dir = "shops", ...props }: Props): JSX.Element {
  return (
    <AssetSlot>
      <PropSet {...props} dir={dir} allParts />
    </AssetSlot>
  );
}
