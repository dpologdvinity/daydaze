// The far body has open sockets, so it needs lightweight eyeballs even at
// distance. Derive them from the shipped eye mesh's bounds, weights and rigid
// face morphs, preserving its coordinate frame, iris UVs and skin binding.
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { FAR_EYE_SEGMENTS } from "../../../game/avatar/farEyes.ts";

/** Both low-poly eyeballs share one geometry and the original eye material. */
export function farEyeGeometry(
  source: THREE.BufferGeometry,
): THREE.BufferGeometry | null {
  const position = source.getAttribute("position");
  const skinIndex = source.getAttribute("skinIndex");
  if (!position || !skinIndex) return null;
  const pieces: THREE.BufferGeometry[] = [];
  const point = new THREE.Vector3();
  for (const sign of [-1, 1]) {
    // The same model-space side test the iris shader uses. The source's
    // normalized, quantized positions and skin binding remain in this frame.
    const bounds = new THREE.Box3();
    let first = -1;
    for (let vertex = 0; vertex < position.count; vertex++) {
      if (Math.sign(position.getX(vertex)) !== sign) continue;
      if (first < 0) first = vertex;
      bounds.expandByPoint(point.fromBufferAttribute(position, vertex));
    }
    if (first < 0 || bounds.isEmpty()) continue;
    const center = bounds.getCenter(new THREE.Vector3());
    const radius = bounds.getSize(new THREE.Vector3()).multiplyScalar(0.5);
    // Original source eyes use front planar UVs. Place the sphere's pole
    // straight ahead (+Z), and sample white at the rear, just like the GLB.
    const sphere = new THREE.SphereGeometry(1, ...FAR_EYE_SEGMENTS).rotateX(
      Math.PI / 2,
    );
    const vertices = sphere.getAttribute("position");
    const uv = sphere.getAttribute("uv");
    const count = vertices.count;
    const joints = new Uint16Array(count * 4);
    const weights = new Float32Array(count * 4);
    for (let vertex = 0; vertex < count; vertex++) {
      point.fromBufferAttribute(vertices, vertex);
      if (point.z > 0)
        uv.setXY(vertex, 0.5 + point.x * 0.5, 0.5 - point.y * 0.5);
      else uv.setXY(vertex, 0.02, 0.5);
      joints[vertex * 4] = skinIndex.getX(first);
      weights[vertex * 4] = 1;
    }
    sphere.setAttribute(
      "skinIndex",
      new THREE.Uint16BufferAttribute(joints, 4),
    );
    sphere.setAttribute(
      "skinWeight",
      new THREE.Float32BufferAttribute(weights, 4),
    );
    sphere
      .scale(radius.x, radius.y, radius.z)
      .translate(center.x, center.y, center.z);
    // Each authored eye morph shifts its whole eyeball by one vector, so a
    // single source vertex carries the entire displacement for this side.
    sphere.morphTargetsRelative = true;
    sphere.morphAttributes.position = (
      source.morphAttributes.position ?? []
    ).map((morph) => {
      const delta = new THREE.Vector3().fromBufferAttribute(morph, first);
      if (!source.morphTargetsRelative)
        delta.sub(point.fromBufferAttribute(position, first));
      const offsets = new Float32Array(count * 3);
      for (let vertex = 0; vertex < count; vertex++)
        delta.toArray(offsets, vertex * 3);
      const attribute = new THREE.Float32BufferAttribute(offsets, 3);
      attribute.name = morph.name;
      return attribute;
    });
    pieces.push(sphere);
  }
  const merged = pieces.length === 2 ? mergeGeometries(pieces) : null;
  for (const piece of pieces) piece.dispose();
  // BufferGeometryUtils preserves the morph arrays, but the target names
  // aren't part of attribute concatenation.
  for (const [i, attribute] of (
    merged?.morphAttributes.position ?? []
  ).entries())
    attribute.name = source.morphAttributes.position?.[i].name ?? "";
  return merged;
}
