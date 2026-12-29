// Tires lying flat, in one instanced draw call, part of `activities/speedway`
// (the corner tire walls in `Track.tsx`). The ring is baked flat into the
// geometry, so each instance carries only a position.
import { useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import type { Vec2 } from "../../../../game/core/walk.ts";

/** A tire center: `at` [x, z] on the ground in meters, `y` the height of its center. */
export type Tyre = { at: Vec2; y: number };

/** Outer radius in meters; the tube is 0.16 m, so the hole is 0.26 m. */
const TYRE_RADIUS = 0.42;

/**
 * Tires lying flat, all in one draw call, as a 5 x 8 segment torus (a
 * deliberately low-poly look). The ring is baked flat into the geometry, so
 * each instance only carries a position; the instance matrices are rewritten
 * when `tyres` changes.
 */
export function Tyres({ tyres }: { tyres: readonly Tyre[] }) {
  const mesh = useRef<THREE.InstancedMesh>(null);
  const geometry = useMemo(() => {
    const g = new THREE.TorusGeometry(TYRE_RADIUS - 0.16, 0.16, 5, 8);
    g.rotateX(Math.PI / 2);
    return g;
  }, []);
  useLayoutEffect(() => {
    const m = mesh.current;
    if (!m) return;
    const place = new THREE.Object3D();
    tyres.forEach((t, i) => {
      place.position.set(t.at[0], t.y, t.at[1]);
      place.updateMatrix();
      m.setMatrixAt(i, place.matrix);
    });
    m.instanceMatrix.needsUpdate = true;
  }, [tyres]);
  return (
    <instancedMesh
      ref={mesh}
      args={[geometry, undefined, tyres.length]}
      frustumCulled={false}
    >
      <meshStandardMaterial color="#14121c" roughness={0.9} />
    </instancedMesh>
  );
}
