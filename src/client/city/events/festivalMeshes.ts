// Converts deterministic fixture plans to owned, bounded Three.js instance buffers.
import * as THREE from "three";
import type {
  FestivalSite,
  FixtureDetail,
} from "../../../game/events/festivals/decor.ts";
import {
  fixturePieces,
  type FixturePiece,
} from "../../../game/events/festivals/fixturePieces.ts";

function geometry(
  kind: FixturePiece["kind"],
  detail: FixtureDetail,
): THREE.BufferGeometry {
  switch (kind) {
    case "box":
      return new THREE.BoxGeometry(1, 1, 1);
    case "orb":
      return new THREE.SphereGeometry(
        0.5,
        detail === "low" ? 8 : 16,
        detail === "low" ? 6 : 10,
      );
    case "cylinder":
      return new THREE.CylinderGeometry(0.5, 0.5, 1, detail === "low" ? 8 : 16);
    case "flag": {
      const shape = new THREE.Shape();
      shape.moveTo(-0.5, 0.5);
      shape.lineTo(0.5, 0.5);
      shape.lineTo(0, -0.5);
      shape.closePath();
      return new THREE.ShapeGeometry(shape);
    }
  }
}

/** One draw per geometry and glow state, with individual instance colors.
 * The transient shimmer is a slow global emissive modulation, never lights. */
export function buildFestivalMeshes(
  site: FestivalSite,
  detail: FixtureDetail,
): THREE.InstancedMesh[] {
  const pieces = fixturePieces(site, detail);
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  const groups = new Map<string, FixturePiece[]>();
  for (const piece of pieces) {
    const key = `${piece.kind}:${Boolean(piece.glow)}`;
    const existing = groups.get(key);
    if (existing) existing.push(piece);
    else groups.set(key, [piece]);
  }
  return [...groups.values()].map((group) => {
    const { kind, glow } = group[0];
    const material = glow
      ? new THREE.MeshBasicMaterial({ color: "#ffffff", toneMapped: false })
      : new THREE.MeshStandardMaterial({
          color: "#ffffff",
          roughness: 0.74,
          metalness: 0.14,
          side: kind === "flag" ? THREE.DoubleSide : THREE.FrontSide,
        });
    const mesh = new THREE.InstancedMesh(
      geometry(kind, detail),
      material,
      group.length,
    );
    mesh.name = glow ? "festival-glow" : `festival-${kind}`;
    group.forEach((piece, i) => {
      dummy.position.set(...piece.at);
      dummy.scale.set(...piece.size);
      dummy.rotation.set(0, 0, piece.tilt ?? 0);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      mesh.setColorAt(i, color.set(piece.color));
    });
    mesh.computeBoundingSphere();
    return mesh;
  });
}
