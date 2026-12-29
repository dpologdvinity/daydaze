// Curb ramps: the yellow tactile warning pad at the four corners of every road
// node (crossing), as on any American sidewalk since the ADA. One instanced
// slab placed from the road graph (`ROAD_NODES`), built once.
import { useEffect, useMemo } from "react";
import { useThree } from "@react-three/fiber";
import * as THREE from "three";
import { ROAD_NODES } from "../../../game/city/layout.ts";

/** Side of a pad (m). */
const SIZE = 1.2;
/** Just above the sidewalk's top (0.14 m). */
const Y = 0.146;
/** From the crossing's center to a corner's pad, along each axis. */
const CORNER = 7.6;

/** Adds the pads to the scene on mount and removes them on unmount; renders nothing itself. */
export function CurbRamps() {
  const scene = useThree((s) => s.scene);
  const mesh = useMemo(() => {
    const m = new THREE.InstancedMesh(
      new THREE.BoxGeometry(SIZE, 0.012, SIZE),
      new THREE.MeshStandardMaterial({
        color: "#c9a52a",
        roughness: 0.85,
        metalness: 0,
      }),
      ROAD_NODES.length * 4,
    );
    m.name = "curb-ramps";
    const t = new THREE.Matrix4();
    let i = 0;
    for (const n of ROAD_NODES) {
      const [x, z] = n.position;
      for (const sx of [-1, 1])
        for (const sz of [-1, 1]) {
          t.makeTranslation(x + sx * CORNER, Y, z + sz * CORNER);
          m.setMatrixAt(i++, t);
        }
    }
    m.count = i;
    m.instanceMatrix.needsUpdate = true;
    m.receiveShadow = true;
    m.frustumCulled = false;
    return m;
  }, []);
  useEffect(() => {
    scene.add(mesh);
    return () => {
      scene.remove(mesh);
      mesh.geometry.dispose();
      mesh.material.dispose();
    };
  }, [mesh, scene]);
  return null;
}
