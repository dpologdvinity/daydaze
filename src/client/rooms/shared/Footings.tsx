// A plain stand-in for a model's footprint: low slabs over the polygons that
// block the walker. A model with blockers uses it as its AssetSlot fallback, so
// a GLB that is loading or failed never leaves an invisible obstacle behind.
// Unlike `FootprintFallback.tsx` (bounding boxes, for a failed load only), the
// slabs follow the true polygon outline and also show while the model loads.
import { useEffect, useMemo } from "react";
import * as THREE from "three";
import type { Vec2 } from "../../../game/core/walk.ts";

/**
 * Slabs `height` meters tall over each of `polygons` (corner lists in room x, z
 * meters, at least three corners each), standing on y = 0, in one dark `color`.
 * Geometries are rebuilt when `polygons` or `height` changes, so pass a stable
 * array; they are disposed on change and unmount (the material is per mesh and
 * is not disposed).
 */
export function Footings({
  polygons,
  height = 0.4,
  color = "#16131c",
}: {
  polygons: readonly (readonly Vec2[])[];
  height?: number;
  color?: string;
}) {
  const geometries = useMemo(
    () =>
      polygons.map((polygon) => {
        // shape y is room -z: the extrusion runs along +z, then lies up as +y
        const shape = new THREE.Shape(
          polygon.map(([x, z]) => new THREE.Vector2(x, -z)),
        );
        const geometry = new THREE.ExtrudeGeometry(shape, {
          depth: height,
          bevelEnabled: false,
        });
        geometry.rotateX(-Math.PI / 2);
        return geometry;
      }),
    [polygons, height],
  );
  useEffect(
    () => () => {
      for (const g of geometries) g.dispose();
    },
    [geometries],
  );
  return (
    <>
      {geometries.map((geometry, i) => (
        <mesh key={i} geometry={geometry}>
          <meshStandardMaterial color={color} roughness={0.8} />
        </mesh>
      ))}
    </>
  );
}
