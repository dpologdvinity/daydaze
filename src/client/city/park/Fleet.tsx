// The offshore fleet (src/game/travel/ships.ts): downloaded ships at anchor, rocking
// on the swell. Each ship is one mesh with one material (a palette strip for
// color, a second strip lighting only the windows, art/marina/build_fleet.py),
// so a ship costs one draw call. `night` (0 by day, 1 at night) dims the hull
// the way the rest of the city dims (CityFurniture) and lights the windows.
// Poses come from the pure shipPose and are written into preallocated
// objects: nothing is allocated per frame. Under reduced motion the ships
// hold still. Used by the city scene (offshore) and other venues with a sea view.

import { useGLTF } from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef, type JSX } from "react";
import * as THREE from "three";
import {
  makePoses,
  shipModel,
  shipPose,
  type ShipSpec,
} from "../../../game/travel/ships.ts";
import { useReducedMotion } from "../../motion.ts";
import { bakedGeometry } from "../../world/bakedGeometry.ts";
import { isMesh } from "../../world/guards.ts";

/** How much of its color a hull keeps at full night (as CityFurniture's 1 - 0.55 * night). */
const NIGHT_DIM = 0.55;
/** How bright the lit windows are at full night. */
const NIGHT_GLOW = 1.6;

/** One mesh of a ship (geometry plus its own material copy): the cruise liner has two (hull, windows), the rest one. */
type Part = {
  geometry: THREE.BufferGeometry;
  material: THREE.MeshStandardMaterial;
};

/** The model's meshes, each with a material of its own (the loader's is shared across rooms). */
function partsOf(scene: THREE.Object3D): Part[] {
  const parts: Part[] = [];
  scene.updateMatrixWorld(true);
  scene.traverse((o) => {
    if (!isMesh(o)) return;
    const material = Array.isArray(o.material) ? o.material[0] : o.material;
    if (material instanceof THREE.MeshStandardMaterial)
      parts.push({ geometry: bakedGeometry(o), material: material.clone() });
  });
  return parts;
}

/**
 * The ships of `fleet`, floating on a water line at height `waterY`. `far`
 * draws the decimated twins (the city's horizon). Wrap in Suspense: the models
 * load on first use.
 */
export function Fleet({
  fleet,
  waterY,
  night,
  power = 1,
  far = false,
}: {
  fleet: readonly ShipSpec[];
  waterY: number;
  night: number;
  /** The grid's power (1; less in a blackout): scales the lit windows only. */
  power?: number;
  far?: boolean;
}): JSX.Element {
  const calm = useReducedMotion();
  const models = useMemo(
    () => [...new Set(fleet.map((s) => shipModel(s.kind, far)))],
    [fleet, far],
  );
  const gltfs = useGLTF(models.map((m) => `/models/${m}.glb`));
  const hulls = useMemo(() => {
    const out = new Map<string, Part[]>();
    models.forEach((model, i) => {
      const scene = gltfs[i]?.scene;
      if (scene) out.set(model, partsOf(scene));
    });
    return out;
  }, [models, gltfs]);
  useEffect(
    () => () => {
      for (const parts of hulls.values())
        for (const { geometry, material } of parts) {
          geometry.dispose();
          material.dispose();
        }
    },
    [hulls],
  );
  // by night the hulls darken and the windows light up (a little over full: fog eats half of it at range)
  useEffect(() => {
    for (const parts of hulls.values())
      for (const { material } of parts) {
        material.color.setScalar(1 - NIGHT_DIM * night);
        material.emissiveIntensity = night * power * NIGHT_GLOW;
      }
  }, [hulls, night, power]);
  // browser tests and the screenshot script wait for the ships to be in
  const canvas = useThree((state) => state.gl.domElement);
  useEffect(() => {
    canvas.dataset.fleet = String(hulls.size);
  }, [canvas, hulls]);
  const poses = useMemo(() => makePoses(fleet.length), [fleet]);
  const groups = useRef<(THREE.Group | null)[]>([]);
  useFrame(({ clock }) => {
    const t = calm ? 0 : clock.elapsedTime;
    for (let i = 0; i < fleet.length; i++) {
      const ship = fleet[i];
      const group = groups.current[i];
      const pose = poses[i];
      if (!ship || !group || !pose) continue;
      shipPose(ship, i, t, pose);
      group.position.set(pose.x, waterY + pose.y, pose.z);
      group.rotation.set(pose.pitch, pose.yaw, pose.roll);
    }
  });
  return (
    <>
      {fleet.map((ship, i) => {
        const parts = hulls.get(shipModel(ship.kind, far));
        return (
          parts && (
            <group
              key={ship.name}
              ref={(g) => {
                groups.current[i] = g;
                if (g) g.rotation.order = "YXZ";
              }}
              scale={ship.scale}
              raycast={() => {}}
            >
              {parts.map(({ geometry, material }, k) => (
                <mesh
                  key={k}
                  geometry={geometry}
                  material={material}
                  raycast={() => {}}
                />
              ))}
            </group>
          )
        );
      })}
    </>
  );
}
