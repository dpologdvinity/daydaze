// A downloaded GLB drawn `count` times as instanced meshes (one per part of
// the model) that a ride moves every frame: `update` is handed a setter that
// places copy k with a matrix. Used for the coaster cars, flume logs and
// Ferris wheel gondolas. Nothing is allocated per frame. The geometry and
// materials are cloned per use and disposed on unmount (textures stay with
// the cached GLB). Used by `./Rides.tsx` and `./MoreRides.tsx`.

import { bakedGeometry } from "../../../world/bakedGeometry.ts";
import { useGLTF } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, type JSX } from "react";
import * as THREE from "three";
import { isMesh } from "../../../world/guards.ts";

/** Places copy `k` with `matrix` (copied into every part's instance buffer). */
export type PlaceCopy = (k: number, matrix: THREE.Matrix4) => void;

/**
 * `url` is the GLB, `count` the copies; `tints` and `emissive` should be
 * stable references (they are memo dependencies: a new array each render would
 * rebuild the meshes). Glass (transmission) is faked with alpha blending.
 */
export function InstancedModel({
  url,
  count,
  update,
  tints,
  emissive,
}: {
  url: string;
  count: number;
  /** Called every frame (after the elapsed seconds) to place each copy. */
  update: (place: PlaceCopy, elapsed: number) => void;
  /** Colors that tint the copies in turn (the model's own colors times these). */
  tints?: readonly string[] | undefined;
  /** Optional self-illumination: adds the final diffuse color (vertex colors and tints included) times this factor as emission, so dark assets stay readable at night. */
  emissive?: number | undefined;
}): JSX.Element {
  const gltf = useGLTF(url);
  const meshes = useMemo(() => {
    gltf.scene.updateMatrixWorld(true);
    const out: THREE.InstancedMesh[] = [];
    gltf.scene.traverse((o) => {
      if (!isMesh(o)) return;
      const geometry = bakedGeometry(o);
      const source = Array.isArray(o.material) ? o.material[0] : o.material;
      const material = source?.clone();
      // transmission makes three.js draw the whole scene a second time into
      // a buffer: fake the glass with plain alpha blending instead
      if (
        material instanceof THREE.MeshPhysicalMaterial &&
        material.transmission > 0
      ) {
        material.transmission = 0;
        material.transparent = true;
        material.opacity = 0.55;
        material.depthWrite = false;
      }
      if (
        emissive !== undefined &&
        emissive > 0 &&
        material instanceof THREE.MeshStandardMaterial
      ) {
        // Inject after color_fragment so vertex colors and instance tints modulate the glow too.
        const before = material.onBeforeCompile;
        const key = material.customProgramCacheKey();
        const hook = "#include <emissivemap_fragment>";
        const uSelfGlow = { value: emissive };
        material.onBeforeCompile = (shader, renderer) => {
          before.call(material, shader, renderer);
          if (!shader.fragmentShader.includes(hook)) return;
          shader.uniforms.uSelfGlow = uSelfGlow;
          shader.fragmentShader = shader.fragmentShader
            .replace("void main() {", "uniform float uSelfGlow;\nvoid main() {")
            .replace(
              hook,
              `${hook}\ntotalEmissiveRadiance += diffuseColor.rgb * uSelfGlow;`,
            );
        };
        material.customProgramCacheKey = () => `${key}|selfGlow`;
        material.needsUpdate = true;
      }
      const inst = new THREE.InstancedMesh(geometry, material, count);
      // the copies move far from the origin: skip the culling test
      inst.frustumCulled = false;
      if (tints?.length)
        for (let k = 0; k < count; k++)
          inst.setColorAt(k, new THREE.Color(tints[k % tints.length]));
      out.push(inst);
    });
    return out;
  }, [gltf, count, tints, emissive]);
  // free the cloned geometry and materials when the ride unloads
  useEffect(
    () => () => {
      for (const m of meshes) {
        m.geometry.dispose();
        if (!Array.isArray(m.material)) m.material.dispose();
        m.dispose();
      }
    },
    [meshes],
  );
  const place = useMemo<PlaceCopy>(
    () => (k, matrix) => {
      for (const m of meshes) m.setMatrixAt(k, matrix);
    },
    [meshes],
  );
  useFrame(({ clock }) => {
    update(place, clock.elapsedTime);
    for (const m of meshes) m.instanceMatrix.needsUpdate = true;
  });
  return (
    <>
      {meshes.map((m, i) => (
        <primitive key={i} object={m} />
      ))}
    </>
  );
}
