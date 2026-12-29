// A stand-in for decor whose model failed to load: plain boxes over the
// footprints the player still collides with, so no invisible wall is left in
// the room. Used as the `fallback` of an AssetBoundary (not of its Suspense,
// so the boxes never flash while the model loads).
import type { JSX } from "react";
import type { Vec2 } from "../../../game/core/walk.ts";

/**
 * One box of `height` meters per footprint (its axis-aligned bounding box in
 * room x, z meters, standing on y = 0), in `color`. A concave or rotated
 * footprint is drawn larger than its outline; an empty polygon would give a
 * non-finite box, so callers pass only real polygons.
 */
export function FootprintFallback({
  footprints,
  height,
  color,
}: {
  footprints: readonly (readonly Vec2[])[];
  height: number;
  color: string;
}): JSX.Element {
  return (
    <>
      {footprints.map((poly, i) => {
        const xs = poly.map(([x]) => x);
        const zs = poly.map(([, z]) => z);
        const [x0, x1] = [Math.min(...xs), Math.max(...xs)];
        const [z0, z1] = [Math.min(...zs), Math.max(...zs)];
        return (
          <mesh key={i} position={[(x0 + x1) / 2, height / 2, (z0 + z1) / 2]}>
            <boxGeometry args={[x1 - x0, height, z1 - z0]} />
            <meshStandardMaterial color={color} roughness={0.7} />
          </mesh>
        );
      })}
    </>
  );
}
