// The Plaza's eight palms (six on the street, two at the water park gate),
// drawn as batched parts instead of the shared Palm's separate meshes.
// `addPalm` adds one palm to a caller-owned `Batch`; used by `Street.tsx` and
// `../Plaza.tsx`.
import * as THREE from "three";
import { lathe, lumpy } from "../../../avatar/dollGeometry.ts";
import { gradientMap } from "../../../avatar/toon.ts";
import type { Batch } from "../../shared/batch.ts";
import { GOLD } from "../../shared/materials.ts";

// Same palm as shared/Palm.tsx, but batched: the shared one costs about
// twelve draw calls each and the Plaza has eight of them.
const TRUNK = new THREE.MeshToonMaterial({ color: "#3a2418", gradientMap });
const FROND = ["#1f5a34", "#2a7240"].map(
  (color) =>
    new THREE.MeshToonMaterial({
      color,
      gradientMap,
      side: THREE.DoubleSide,
    }),
);

// Lazily built geometry shared by every palm in every mount (never disposed,
// like the materials above): one pot, one trunk, one frond blade.
let parts:
  | {
      pot: THREE.BufferGeometry;
      trunk: THREE.BufferGeometry;
      frond: THREE.BufferGeometry;
    }
  | undefined;

/** Builds (once) and returns the shared pot, trunk and frond geometry. The
 * frond is a 0.34 x 1.1 m blade pinched at the base, tapering and curving
 * back (-z) toward its tip. */
function palmParts() {
  if (parts) return parts;
  const trunk = lumpy(
    lathe(
      [
        [0, 0.07],
        [0.6, 0.055],
        [1.2, 0.045],
        [1.7, 0.04],
        [1.75, 0],
      ],
      10,
    ),
    0.008,
    40,
  );
  const frond = new THREE.PlaneGeometry(0.34, 1.1, 1, 12);
  const p = frond.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const y = (p.getY(i) + 0.55) / 1.1;
    p.setX(
      i,
      p.getX(i) * Math.sin(Math.PI * Math.min(1, y * 1.1)) * (1 - y * 0.4),
    );
    p.setY(i, y * 1.1);
    p.setZ(i, -0.6 * y * y);
  }
  frond.computeVertexNormals();
  const pot = new THREE.CylinderGeometry(0.26, 0.2, 0.5, 20);
  parts = { pot, trunk, frond };
  return parts;
}

/** Adds one potted palm to `b`: a gold pot, a trunk and ten fronds fanned
 * around the crown. (x, y, z) is the pot's base; `scale` scales everything,
 * like the shared Palm. */
export function addPalm(b: Batch, x: number, y: number, z: number, scale = 1) {
  const { pot, trunk, frond } = palmParts();
  const at = (dy: number): [number, number, number] => [x, y + dy * scale, z];
  b.add(pot, GOLD, { position: at(0.25), scale }).add(trunk, TRUNK, {
    position: at(0.45),
    scale,
  });
  // ten fronds, alternating two greens, each tilted out and turned evenly
  for (let i = 0; i < 10; i++) {
    b.add(frond, FROND[i % 2], {
      position: at(2.15),
      rotation: [-0.5 - (i % 3) * 0.25, (i / 10) * Math.PI * 2, 0],
      scale,
    });
  }
}
