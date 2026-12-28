// A Meshy arch (two legs round a walk-through) fitted into a room: the size the
// client fits the model to and the legs' blockers come from the same shipped
// measurements, so a model and its footprint cannot drift apart. Used by the
// Starlight Galleria's runway arch and the Vinyl Vault's sound crown.
import type { Vec2 } from "../../core/walk.ts";

/** The GLB as shipped, in meters (qa_glb.mjs); `gap` is half the opening
 * between the legs at its narrowest below head height. */
export type ShippedArch = {
  width: number;
  depth: number;
  height: number;
  gap: number;
};

export type FittedArch = {
  /** What the client fits the model to (Prop's width, depth and height). */
  fit: { width: number; depth: number; height: number };
  /** The clear walk-through between the legs. */
  opening: number;
  /** Half the opening: the legs' inner faces. */
  gap: number;
};

/** The shipped arch scaled uniformly so its `width` or `height` is the given one. */
export function fitArch(
  shipped: ShippedArch,
  size: { width: number } | { height: number },
): FittedArch {
  const k =
    "width" in size ? size.width / shipped.width : size.height / shipped.height;
  return {
    fit: {
      width: shipped.width * k,
      depth: shipped.depth * k,
      height: shipped.height * k,
    },
    opening: 2 * shipped.gap * k,
    gap: shipped.gap * k,
  };
}

/** The two legs' footprints for an arch standing at `at` with its opening on
 * the x axis (open front and back); the walk-through between them stays free. */
export function archLegs(at: Vec2, arch: FittedArch): readonly Vec2[][] {
  const [x, z] = at;
  const outer = arch.fit.width / 2;
  const half = arch.fit.depth / 2;
  return [-1, 1].map((side): Vec2[] => {
    const a = x + side * arch.gap;
    const b = x + side * outer;
    const [x0, x1] = a < b ? [a, b] : [b, a];
    return [
      [x0, z - half],
      [x1, z - half],
      [x1, z + half],
      [x0, z + half],
    ];
  });
}
