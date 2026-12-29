// The lines between the side streets' utility poles (spans in
// src/game/city/street/poles.ts): every span is a shallow sag of a few thin
// segments, all merged into one dark mesh, drawn on the high detail tier only.
import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { WIRE_SPANS } from "../../../game/city/street/poles.ts";
import { useDetail } from "../../world/quality.ts";

/** Straight segments per wire span. */
const SEGMENTS = 8;
/** Wire thickness (m). */
const GAUGE = 0.028;

/** Builds one merged geometry for every span (a box per segment), or null when there are none. Runs once, so its temporaries are fine. */
function wireGeometry(): THREE.BufferGeometry | null {
  const pieces: THREE.BufferGeometry[] = [];
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const mid = new THREE.Vector3();
  const dir = new THREE.Vector3();
  const q = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const m = new THREE.Matrix4();
  for (const s of WIRE_SPANS) {
    for (let i = 0; i < SEGMENTS; i++) {
      const t0 = i / SEGMENTS;
      const t1 = (i + 1) / SEGMENTS;
      // a parabola is a catenary's shape to the eye at this sag; `sag` (m) is the drop at the middle
      a.set(
        s.from[0] + (s.to[0] - s.from[0]) * t0,
        s.from[1] - 4 * s.sag * t0 * (1 - t0),
        s.from[2] + (s.to[2] - s.from[2]) * t0,
      );
      b.set(
        s.from[0] + (s.to[0] - s.from[0]) * t1,
        s.from[1] - 4 * s.sag * t1 * (1 - t1),
        s.from[2] + (s.to[2] - s.from[2]) * t1,
      );
      dir.subVectors(b, a);
      const len = dir.length();
      const piece = new THREE.BoxGeometry(GAUGE, len, GAUGE);
      q.setFromUnitVectors(up, dir.normalize());
      mid.addVectors(a, b).multiplyScalar(0.5);
      m.compose(mid, q, new THREE.Vector3(1, 1, 1));
      piece.applyMatrix4(m);
      pieces.push(piece);
    }
  }
  if (pieces.length === 0) return null;
  const merged = mergeGeometries(pieces);
  for (const p of pieces) p.dispose();
  return merged;
}

/** The overhead wires; renders nothing below the high detail tier. */
export function Wires() {
  const high = useDetail() === "high";
  const geometry = useMemo(() => (high ? wireGeometry() : null), [high]);
  const material = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: "#15130f",
        roughness: 0.85,
        metalness: 0.1,
      }),
    [],
  );
  useEffect(
    () => () => {
      geometry?.dispose();
      material.dispose();
    },
    [geometry, material],
  );
  if (!geometry) return null;
  return <mesh geometry={geometry} material={material} castShadow={false} />;
}
