// Filipino dishes from the Meshy food and mango sets (public/models/meshy/, sizes in
// game/food/dishes.ts): trays, plates and bowls on a counter or table. One
// instanced draw per dish kind, however many of it stand in a room. Loading is
// guarded by an `AssetSlot`; pass `fallback` to show something meanwhile (and
// when a model fails to load).

import { useMemo, type JSX, type ReactNode } from "react";
import { DISHES, type Dish, type DishId } from "../../../game/food/dishes.ts";
import { AssetSlot } from "./AssetBoundary.tsx";
import { PropSet } from "./Prop.tsx";

/** One dish: which, and where it stands (y is its base). */
export type DishAt = {
  dish: DishId;
  x: number;
  y: number;
  z: number;
  yaw?: number;
};

/** Every dish in `items`, grouped by kind into instanced sets. `yaw` is
 * radians about +y. */
export function Dishes({
  items,
  scale = 1,
  fallback = null,
}: {
  items: readonly DishAt[];
  /** Multiplies every dish's fit box (counter dishes read small from the
   * camera, table settings don't). Each dish's footprint box is square (its
   * `width` on both x and z). */
  scale?: number;
  fallback?: ReactNode;
}): JSX.Element {
  const groups = useMemo(() => {
    const by = new Map<DishId, [number, number, number, number][]>();
    for (const { dish, x, y, z, yaw = 0 } of items) {
      const list = by.get(dish) ?? [];
      list.push([x, y, z, yaw]);
      by.set(dish, list);
    }
    return [...by];
  }, [items]);
  return (
    <AssetSlot fallback={fallback}>
      {groups.map(([id, at]) => {
        const { width, height, folder = "food" }: Dish = DISHES[id];
        return (
          <PropSet
            key={id}
            model={id}
            dir={`meshy/${folder}`}
            width={width * scale}
            depth={width * scale}
            height={height * scale}
            at={at}
          />
        );
      })}
    </AssetSlot>
  );
}
