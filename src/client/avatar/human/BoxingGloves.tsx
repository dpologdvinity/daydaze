// The downloaded glove is fitted to the wrist and knuckle directions of both
// doll rigs. A mirrored copy covers the other hand; both follow their bones.
import { useGLTF } from "@react-three/drei";
import { useLayoutEffect, useMemo } from "react";
import * as THREE from "three";
import { AssetSlot } from "../../rooms/shared/AssetBoundary.tsx";

type Props = {
  bones: ReadonlyMap<string, THREE.Bone>;
  restInverse: ReadonlyMap<string, THREE.Matrix4>;
};

function FittedGloves({
  bones,
  restInverse,
  model,
}: Props & { model: "boxing-gloves" | "boxing-gloves-hi" }) {
  const { scene } = useGLTF(`/models/boxing/${model}.glb`);
  const gloves = useMemo(
    () =>
      (["Left", "Right"] as const).flatMap((side) => {
        const key = `mixamorig${side}Hand`;
        const bone = bones.get(key);
        const inverse = restInverse.get(key);
        const middle = restInverse.get(`${key}Middle1`);
        if (!bone || !inverse || !middle) return [];
        // Both inverse matrices come from the same unparented rest pose.
        // Recover the knuckle's model-space position, then map it into the
        // wrist's local frame, where the wrist itself is at the origin.
        const knuckleInWrist = new THREE.Vector3()
          .setFromMatrixPosition(middle.clone().invert())
          .applyMatrix4(inverse);
        const axis = knuckleInWrist.normalize();
        const glove = scene.clone(true);
        glove.name = `${model}-${side}`;
        glove.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), axis);
        glove.scale.set(side === "Left" ? -0.58 : 0.58, 0.58, 0.58);
        glove.position.copy(axis).multiplyScalar(-0.05);
        return [{ bone, glove }];
      }),
    [bones, restInverse, scene, model],
  );
  useLayoutEffect(() => {
    for (const { bone, glove } of gloves) bone.add(glove);
    return () => {
      for (const { bone, glove } of gloves) bone.remove(glove);
    };
  }, [gloves]);
  return null;
}

export function BoxingGloves(props: Props) {
  return (
    <AssetSlot
      fallback={
        <AssetSlot>
          <FittedGloves {...props} model="boxing-gloves" />
        </AssetSlot>
      }
    >
      <FittedGloves {...props} model="boxing-gloves-hi" />
    </AssetSlot>
  );
}
