// The city's photoreal trees (public/models/nature/real-tree-*-lo.glb, CC-BY
// Sketchfab models listed in docs/assets.md) for an outdoor room's border: the
// same download the street and the park use, drawn as one instanced mesh per
// tree model and part, with the leaf cards cut out. A tree's model is picked
// by its place, so a row is never one tree repeated. Instancing is done by
// `Scatter` (`../activities/zoo/Scatter.tsx`), which the zoo also uses.

import { useMemo, type JSX } from "react";
import { hash } from "../../../game/city/hash.ts";
import type { Spot } from "../../../game/venues/outdoors/zoo.ts";
import { Scatter } from "../activities/zoo/Scatter.tsx";

/** The real-tree variants drawn in rooms (the files `real-tree-1` to `-8` exist;
 * these six read as summer greens). */
const VARIANTS = [1, 2, 3, 4, 6, 7] as const;

/** A tree to plant: where, and how much of the model's 7.5 to 12 m height. */
export type TreeAt = { x: number; z: number; scale: number };

/**
 * Photoreal trees at `trees` ([x, z] in room meters, standing on y = 0). Each
 * tree's model and yaw come from a hash of its place, so the same room always
 * plants the same trees. Wrap in a Suspense (the models load). `trees` should
 * be stable, since its identity rebuilds the instance lists.
 */
export function RealTrees({
  trees,
}: {
  trees: readonly TreeAt[];
}): JSX.Element {
  const byVariant = useMemo(() => {
    const groups = new Map<number, Spot[]>();
    for (const t of trees) {
      const v = VARIANTS[Math.floor(hash(t.x, t.z, 7) * VARIANTS.length)] ?? 1;
      const list = groups.get(v) ?? [];
      list.push({
        x: t.x,
        z: t.z,
        yaw: hash(t.x, t.z, 8) * Math.PI * 2,
        sx: t.scale,
        sy: t.scale,
        sz: t.scale,
      });
      groups.set(v, list);
    }
    return [...groups];
  }, [trees]);
  return (
    <>
      {byVariant.map(([v, spots]) => (
        <Scatter
          key={v}
          url={`/models/nature/real-tree-${v}-lo.glb`}
          spots={spots}
          cutout
        />
      ))}
    </>
  );
}
