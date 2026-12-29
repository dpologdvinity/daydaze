// Tree pits: the square of bare soil cut into the sidewalk around every street
// tree, with a low iron edging and a knee-high iron tree guard (four posts
// and two rails a side), as on any New York block. One instanced box for the
// soil, one for the edging and one merged guard, placed from the tree spots
// CityTrees.tsx already streams (`cityTrees`), so a reload moves all three
// together. Capacity is `CAPACITY` pits; spots past it are not drawn.
import { useEffect, useMemo } from "react";
import { useThree } from "@react-three/fiber";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { cityTrees } from "./CityTrees.tsx";
import { groundMaps, worldMapped } from "../worldTexture.ts";

/** Instances allocated per mesh. */
const CAPACITY = 1024;
/** Side of the soil square (m). */
const SIZE = 1.6;
/** Just above the sidewalk's top (0.14 m). */
const Y = 0.145;

/** Draws a pit and guard at every streamed tree spot; renders nothing itself. */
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
    // the edging: one flat slab a little wider than the soil, so its rim shows
    // around the soil square (it sits just under the soil)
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
    // the guard: a post at each corner and two rails a side, one geometry
    const half = SIZE / 2 + 0.1;
    const bars: THREE.BufferGeometry[] = [];
    for (const sx of [-1, 1])
      for (const sz of [-1, 1])
        bars.push(
          new THREE.BoxGeometry(0.05, 0.55, 0.05).translate(
            sx * half,
            0.275,
            sz * half,
          ),
        );
    for (const side of [-1, 1])
      for (const y of [0.2, 0.5]) {
        bars.push(
          new THREE.BoxGeometry(half * 2, 0.03, 0.03).translate(
            0,
            y,
            side * half,
          ),
        );
        bars.push(
          new THREE.BoxGeometry(0.03, 0.03, half * 2).translate(
            side * half,
            y,
            0,
          ),
        );
      }
    const guard = new THREE.InstancedMesh(
      mergeGeometries(bars),
      new THREE.MeshStandardMaterial({
        color: "#1f2224",
        roughness: 0.55,
        metalness: 0.6,
      }),
      CAPACITY,
    );
    guard.name = "tree-pit-guard";
    guard.castShadow = true;
    for (const b of bars) b.dispose();
    for (const m of [soil, frame, guard]) {
      m.count = 0;
      m.receiveShadow = true;
      m.frustumCulled = false;
    }
    return { soil, frame, guard };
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
      m.makeTranslation(s.x, Y, s.z);
      meshes.guard.setMatrixAt(i, m);
    }
    for (const mesh of [meshes.soil, meshes.frame, meshes.guard]) {
      mesh.count = n;
      mesh.instanceMatrix.needsUpdate = true;
    }
  }, [meshes, spots]);

  useEffect(() => {
    scene.add(meshes.soil, meshes.frame, meshes.guard);
    return () => {
      scene.remove(meshes.soil, meshes.frame, meshes.guard);
      for (const mesh of [meshes.soil, meshes.frame, meshes.guard]) {
        mesh.geometry.dispose();
        mesh.material.dispose();
      }
    };
  }, [meshes, scene]);
  return null;
}
