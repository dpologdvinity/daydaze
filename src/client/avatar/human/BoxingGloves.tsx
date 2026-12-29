// The downloaded glove is fitted to the wrist and knuckle directions of both
// doll rigs. A mirrored copy covers the other hand; both follow their bones.
// Mounted by `HumanDoll.tsx` when a doll boxes (`FightOpponent`, the player).
import { useGLTF } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useLayoutEffect, useMemo, useState, type RefObject } from "react";
import * as THREE from "three";
import { useDetail } from "../../world/quality.ts";
import { AssetSlot } from "../../rooms/shared/AssetBoundary.tsx";

/** The doll's skeleton by bone name and each bone's inverse rest matrix. */
type Props = {
  bones: ReadonlyMap<string, THREE.Bone>;
  restInverse: ReadonlyMap<string, THREE.Matrix4>;
};

/** Parents a copy of the glove model to each hand bone (the left one mirrored
 * with a negative x scale), turned along the wrist-to-knuckle direction and
 * shrunk to 0.58 of the model's size. `model` is the base or the dense file. */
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

/** Both gloves: the dense model near the camera (or always on high model
 * detail), the base model for distant dolls on lower detail. `far` is the
 * doll's shared far-LOD flag; the base model is the fallback while the dense one loads. */
export function BoxingGloves({
  far,
  ...props
}: Props & { far: RefObject<boolean> }) {
  const high = useDetail() === "high";
  const [distant, setDistant] = useState(far.current);
  useFrame(() => {
    if (far.current !== distant) setDistant(far.current);
  });
  const fallback = (
    <AssetSlot key="base">
      <FittedGloves {...props} model="boxing-gloves" />
    </AssetSlot>
  );
  if (!high && distant) return fallback;
  return (
    <AssetSlot key="high" fallback={fallback}>
      <FittedGloves {...props} model="boxing-gloves-hi" />
    </AssetSlot>
  );
}
