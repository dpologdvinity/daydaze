// Wearable CC0 medical face mask fitted in Blender (art/doll/blender/face_mask.py)
// as face-mask.glb / face-mask-m.glb, re-bound rigidly to the doll's head bone.

import { useGLTF } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { isSkinnedMesh } from "../../world/guards.ts";
import { MODELS } from "./models.ts";

export function faceMaskUrl(suffix: string): string {
  return `${MODELS}/face-mask${suffix}.glb`;
}

/** Renders the fitted medical face mask bound to `bones` when worn. */
export function FaceMask({
  suffix,
  bones,
  far,
}: {
  suffix: string;
  bones: Map<string, THREE.Bone>;
  far: { current: boolean };
}) {
  const { scene } = useGLTF(faceMaskUrl(suffix));
  const built = useMemo(() => {
    const group = new THREE.Group();
    const meshes: THREE.SkinnedMesh[] = [];
    scene.traverse((o) => {
      if (!isSkinnedMesh(o)) return;
      const mesh = o.clone();
      mesh.bind(
        new THREE.Skeleton(
          o.skeleton.bones.map((b) => bones.get(b.name) ?? b),
          o.skeleton.boneInverses,
        ),
        o.bindMatrix,
      );
      mesh.frustumCulled = false;
      group.add(mesh);
      meshes.push(mesh);
    });
    return { group, meshes };
  }, [scene, bones]);

  useEffect(() => {
    return () => {
      for (const mesh of built.meshes) mesh.skeleton.dispose();
    };
  }, [built]);

  useFrame(() => {
    const show = !far.current;
    if (built.group.visible !== show) built.group.visible = show;
  });

  return <primitive object={built.group} />;
}
