// On the low tier a walk-in's contents can draw through an opening or from
// inside its shell. Test the camera against those bounds before drawing it.
// Used by WalkInInteriors.tsx; the walk-in data is in
// game/city/buildings/walkIns.ts.
import * as THREE from "three";
import type { WalkIn } from "../../../game/city/buildings/walkIns.ts";

/** Allow for the camera's near plane when it crosses an opening. */
const EDGE_PAD = 0.15;

/**
 * Returns a camera test for one walk-in: true when the camera is inside the
 * padded shell, or when its frustum sees through one of the openings (doors,
 * windows), so contents draw only when they can be seen. The returned test
 * reuses scratch objects, so it allocates nothing per call.
 */
export function walkInVisibility(
  walkIn: WalkIn,
): (camera: THREE.Camera) => boolean {
  const floor = walkIn.floor.origin[1];
  const shell = new THREE.Box3();
  const point = new THREE.Vector3();
  for (const [x, z] of walkIn.footprint) {
    shell.expandByPoint(point.set(x, floor, z));
    shell.expandByPoint(point.set(x, floor + walkIn.shell.height, z));
  }
  shell.expandByScalar(EDGE_PAD);
  const openings = walkIn.openings.map(({ a, b, bottom, top }) =>
    new THREE.Box3(
      new THREE.Vector3(Math.min(a[0], b[0]), bottom, Math.min(a[1], b[1])),
      new THREE.Vector3(Math.max(a[0], b[0]), top, Math.max(a[1], b[1])),
    ).expandByScalar(EDGE_PAD),
  );
  const projection = new THREE.Matrix4();
  const frustum = new THREE.Frustum();

  return (camera) => {
    camera.getWorldPosition(point);
    if (shell.containsPoint(point)) return true;
    projection.multiplyMatrices(
      camera.projectionMatrix,
      camera.matrixWorldInverse,
    );
    frustum.setFromProjectionMatrix(projection);
    // The near clip can cut through the doorway while leaving the room
    // visible beyond it. Keep the plane facing forward but move it to the eye.
    const near = frustum.planes[5];
    near.setFromNormalAndCoplanarPoint(near.normal, point);
    for (const opening of openings) {
      if (frustum.intersectsBox(opening)) return true;
    }
    return false;
  };
}
