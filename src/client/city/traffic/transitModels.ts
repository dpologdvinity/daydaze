// Downloaded, merged transport meshes (the Line 1 bus and its stop sign). One
// draw per model and level of detail, with pooled transforms. Past 35 m (and
// always on the low tier) the simplified `-lo` geometry is used; nothing is
// drawn beyond 180 m (80 m on the low tier).
import { useGLTF } from "@react-three/drei";
import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { bakedGeometry } from "../../world/bakedGeometry.ts";
import { boxMapped } from "../worldTexture.ts";
import { useDaylight } from "../weather/daylight.ts";
import { isMesh } from "../../world/guards.ts";

// Cars, taxis and vans in traffic are the car bodies now (trafficBodies.ts).
/** Which transit model: the city bus or the bus-stop sign. */
export type TransitModel = "bus" | "stop";
const ALL: readonly TransitModel[] = ["bus", "stop"];
const URLS = ALL.flatMap((kind) =>
  [false, true].map((lo) => `/models/transit/${kind}${lo ? "-lo" : ""}.glb`),
);
const white = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
white.needsUpdate = true;
const matrix = new THREE.Matrix4(),
  p = new THREE.Vector3(),
  q = new THREE.Quaternion();
const scale = new THREE.Vector3(1, 1, 1),
  up = new THREE.Vector3(0, 1, 0);

/**
 * Loads the full and `-lo` models of `kinds` and builds one instanced mesh each
 * (`capacity` copies). Returns `models[kindIndex][0 | 1]` (full, simplified)
 * and the flat list `all`; the caller mounts the meshes. Dims their emissive
 * by the night and disposes everything on unmount.
 */
export function useTransitModels(
  kinds: readonly TransitModel[],
  capacity: number,
) {
  const gltfs = useGLTF(URLS);
  const day = useDaylight();
  const models = useMemo(
    () =>
      kinds.map((kind) =>
        [false, true].map((lo) => {
          const scene = gltfs[ALL.indexOf(kind) * 2 + Number(lo)].scene;
          scene.updateMatrixWorld(true);
          let geometry: THREE.BufferGeometry | undefined;
          scene.traverse((o) => {
            if (isMesh(o)) geometry = bakedGeometry(o);
          });
          if (!geometry) throw new Error(`Empty transit model: ${kind}`);
          const mat = boxMapped(
            new THREE.MeshStandardMaterial({
              vertexColors: true,
              map: white,
              roughness: 0.72,
              emissive: "#64788c",
            }),
            0.5,
            { weather: true },
          );
          const mesh = new THREE.InstancedMesh(geometry, mat, capacity);
          mesh.frustumCulled = false;
          mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
          mesh.count = 0;
          return mesh;
        }),
      ),
    [gltfs, kinds, capacity],
  );
  const all = useMemo(() => models.flat(), [models]);
  useEffect(() => {
    for (const mesh of all)
      if (mesh.material instanceof THREE.MeshStandardMaterial)
        mesh.material.emissiveIntensity = 0.06 + 0.22 * day.neon;
  }, [all, day.neon]);
  useEffect(
    () => () => {
      for (const mesh of all) {
        mesh.geometry.dispose();
        if (mesh.material instanceof THREE.Material) mesh.material.dispose();
        mesh.dispose();
      }
    },
    [all],
  );
  return { models, all };
}

/** Empties every mesh at the start of a frame. */
export function resetTransit(all: readonly THREE.InstancedMesh[]) {
  for (const mesh of all) mesh.count = 0;
}
/**
 * Adds one copy of model `model` (an index into the `kinds` passed to
 * `useTransitModels`) at (x, z) turned `yaw`, `distance` meters from the
 * camera: skipped past the draw range or when the mesh is full.
 */
export function placeTransit(
  models: THREE.InstancedMesh[][],
  model: number,
  x: number,
  z: number,
  yaw: number,
  distance: number,
  low: boolean,
) {
  if (distance > (low ? 80 : 180)) return;
  const mesh = models[model][Number(low || distance > 35)];
  if (mesh.count >= mesh.instanceMatrix.count) return;
  matrix.compose(p.set(x, 0, z), q.setFromAxisAngle(up, yaw), scale);
  mesh.setMatrixAt(mesh.count++, matrix);
}
/** Uploads this frame's matrices. */
export function updateTransit(all: readonly THREE.InstancedMesh[]) {
  for (const mesh of all) mesh.instanceMatrix.needsUpdate = true;
}
