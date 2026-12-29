// Local frames for Batch: author a wall or prop's pieces around its own origin,
// then bake them into room space by the frame's position, yaw and uniform
// scale. Used by the set dressing in `details.ts`.

import * as THREE from "three";
import { Batch, type Pose } from "./batch.ts";

/** The yaw axis. */
const UP = new THREE.Vector3(0, 1, 0);

/** Where a wall or prop sits in the room: position `x`, `y`, `z` in meters (each
 * default 0), yaw `ry` in radians about +y (default 0, facing +z) and a uniform
 * scale `s` (default 1). Pieces are authored in its local space. */
export type Frame = {
  x?: number;
  y?: number;
  z?: number;
  ry?: number;
  s?: number;
};

/**
 * Returns an `add(geometry, material, pose)` that bakes each piece, posed in
 * the frame's local space, into room space and adds it to `batch` (chainable).
 * Geometries are copied, so the inputs can be shared.
 */
export function inFrame(batch: Batch, frame: Frame) {
  const base = new THREE.Matrix4().compose(
    new THREE.Vector3(frame.x ?? 0, frame.y ?? 0, frame.z ?? 0),
    new THREE.Quaternion().setFromAxisAngle(UP, frame.ry ?? 0),
    new THREE.Vector3(frame.s ?? 1, frame.s ?? 1, frame.s ?? 1),
  );
  return {
    add(
      geometry: THREE.BufferGeometry,
      material: THREE.Material,
      pose: Pose = {},
    ) {
      const g = geometry
        .clone()
        .applyMatrix4(base.clone().multiply(local(pose)));
      batch.add(g, material);
      return this;
    },
  };
}

/** A `Pose`'s local matrix (position, Euler XYZ rotation, scale), with its
 * defaults filled in. */
function local({
  position = [0, 0, 0],
  rotation = [0, 0, 0],
  scale = 1,
}: Pose) {
  const s =
    typeof scale === "number"
      ? new THREE.Vector3(scale, scale, scale)
      : new THREE.Vector3(...scale);
  return new THREE.Matrix4().compose(
    new THREE.Vector3(...position),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(...rotation)),
    s,
  );
}
