// Baked ambient occlusion for the Performance tier: soft dark pads on the
// ground under things that stand on it (cars, street furniture), one instanced
// draw for all of a kind. Wherever the occlusion pass runs (Balanced,
// Realistic) the pads are hidden, as the pass darkens the same spots.
import * as THREE from "three";

/** A pad sits this far (meters) above the surface it darkens. */
export const PAD_LIFT = 0.01;

/**
 * An instanced mesh of `capacity` unit pads lying on the ground: a 1 m square
 * (scale an instance to its footprint) with a soft round fall-off. Hidden and
 * empty until the caller sets `count` and `visible`.
 */
export function contactPads(capacity: number) {
  const canvas = document.createElement("canvas");
  // 64 px is plenty for a blurry shadow blob
  canvas.width = canvas.height = 64;
  const g = canvas.getContext("2d");
  if (!g) throw new Error("no 2d context for the contact pad");
  // a soft round blob, darkest in the middle (opaque out to radius 6 px),
  // fading to clear at the 32 px edge
  const fade = g.createRadialGradient(32, 32, 6, 32, 32, 32);
  fade.addColorStop(0, "rgba(0,0,0,1)");
  fade.addColorStop(0.45, "rgba(0,0,0,0.75)");
  fade.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = fade;
  g.fillRect(0, 0, 64, 64);
  const map = new THREE.CanvasTexture(canvas);
  const material = new THREE.MeshBasicMaterial({
    map,
    transparent: true,
    // dark enough to ground an object, light enough not to read as a hole
    opacity: 0.7,
    depthWrite: false,
    // over the ground (instances sit a hair above it) without z-fighting
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const mesh = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
    material,
    capacity,
  );
  // instances are scattered over the whole city, so the mesh's own bounds
  // (the unit plane) would wrongly cull them
  mesh.frustumCulled = false;
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.count = 0;
  mesh.visible = false;
  return { mesh, material };
}
