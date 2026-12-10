// Tree pits: the square of bare soil cut into the sidewalk around every street
// tree, with a low iron edging, as on any New York block. One instanced box
// for the soil and one for the frame, placed from the tree spots CityTrees
// already streams (cityTrees), so a reload moves both together.
import { useEffect, useMemo } from "react";
import { useThree } from "@react-three/fiber";
import * as THREE from "three";
import { cityTrees } from "./CityTrees.tsx";
import { groundMaps, worldMapped } from "./worldTexture.ts";

const CAPACITY = 1024;
const SIZE = 1.6;
/** Just above the sidewalk's top (0.14 m). */
const Y = 0.145;

export function TreePits() {
  const scene = useThree((s) => s.scene);
  const { spots } = cityTrees.use();
  const meshes = useMemo(() => {
    const soil = new THREE.InstancedMesh(
      new THREE.BoxGeometry(SIZE, 0.02, SIZE),
      worldMapped(
        new THREE.MeshStandardMaterial({
          ...groundMaps("park_sand"),
          color: "#3a2e24",
          roughness: 1,
        }),
        0.8,
      ),
      CAPACITY,
    );
    soil.name = "tree-pit-soil";
    // the edging: four flat bars, drawn as one thin hollow frame of two boxes
    const frame = new THREE.InstancedMesh(
      new THREE.BoxGeometry(SIZE + 0.16, 0.06, SIZE + 0.16),
      new THREE.MeshStandardMaterial({
        color: "#2b2b2d",
        roughness: 0.6,
        metalness: 0.5,
      }),
      CAPACITY,
    );
    frame.name = "tree-pit-frame";
    for (const m of [soil, frame]) {
      m.count = 0;
      m.receiveShadow = true;
      m.frustumCulled = false;
    }
    return { soil, frame };
  }, []);

  useEffect(() => {
    const m = new THREE.Matrix4();
    const n = Math.min(CAPACITY, spots.length);
    for (let i = 0; i < n; i++) {
      const s = spots[i];
      if (!s) continue;
      m.makeTranslation(s.x, Y + 0.01, s.z);
      meshes.soil.setMatrixAt(i, m);
      m.makeTranslation(s.x, Y - 0.02, s.z);
      meshes.frame.setMatrixAt(i, m);
    }
    for (const mesh of [meshes.soil, meshes.frame]) {
      mesh.count = n;
      mesh.instanceMatrix.needsUpdate = true;
    }
  }, [meshes, spots]);

  useEffect(() => {
    scene.add(meshes.soil, meshes.frame);
    return () => {
      scene.remove(meshes.soil, meshes.frame);
      for (const mesh of [meshes.soil, meshes.frame]) {
        mesh.geometry.dispose();
        mesh.material.dispose();
      }
    };
  }, [meshes, scene]);
  return null;
}
