// The Plaza's street furniture along the curb, the way a real pedestrian plaza
// has it: steel bollards, a fire hydrant, litter bins, a bike rack, a
// newspaper box and a mailbox. The models are the city's street kit
// (public/models/street, CC0 Quaternius and Poly Haven, see docs/assets.md),
// each drawn instanced where it stands; the bollards are one merged mesh.

import { useMemo, type JSX } from "react";
import * as THREE from "three";
import type { Spot } from "../../../../game/venues/outdoors/zoo.ts";
import { Batch } from "../../shared/batch.ts";
import { Scatter } from "../zoo/Scatter.tsx";
import { CURB_Z, LAMPS, PLANTERS } from "./layout.ts";

/** A unit-scale placement for a kit piece at (x, z) turned by `yaw`. */
const spot = (x: number, z: number, yaw = 0): Spot => ({
  x,
  z,
  yaw,
  sx: 1,
  sy: 1,
  sz: 1,
});

/** What stands on the sidewalk's curb edge, by model. Clear of the planters, lamps and benches. */
const KIT: readonly { model: string; spots: readonly Spot[] }[] = [
  { model: "hydrant", spots: [spot(-11.3, CURB_Z - 0.45)] },
  {
    model: "trashcan",
    spots: [spot(-7.3, CURB_Z - 0.4), spot(8.7, CURB_Z - 0.4, Math.PI)],
  },
  { model: "bikerack", spots: [spot(1.4, CURB_Z - 0.5, Math.PI / 2)] },
  { model: "newsbox", spots: [spot(-9.7, CURB_Z - 0.45, Math.PI)] },
  { model: "mailbox", spots: [spot(11.2, CURB_Z - 0.45, Math.PI)] },
];

/** True where a bollard at `x` along the curb blocks nothing: it must stay
 * clear of the zebra crossing (|x| <= 2.6), the planters, the lamps and the
 * kit pieces. */
const clear = (x: number): boolean =>
  Math.abs(x) > 2.6 &&
  PLANTERS.every((p) => x < p.x0 - 0.5 || x > p.x1 + 0.5) &&
  LAMPS.every(([lx]) => Math.abs(x - lx) > 0.9) &&
  KIT.every((k) => k.spots.every((s) => Math.abs(x - s.x) > 1.1));

/** Dark steel for the bollards. */
const STEEL = new THREE.MeshStandardMaterial({
  color: "#33343b",
  metalness: 0.6,
  roughness: 0.45,
});

/** The street kit and bollards along the Plaza's curb. Needs a Suspense
 * boundary: the kit models load as GLBs. */
export function StreetKit(): JSX.Element {
  const bollards = useMemo(() => {
    // a bollard every 1.9 m, skipping the blocked spots; a post plus a ball top
    const b = new Batch();
    for (let x = -11.6; x <= 11.7; x += 1.9)
      if (clear(x)) {
        b.add(new THREE.CylinderGeometry(0.065, 0.075, 0.9, 12), STEEL, {
          position: [x, 0.45, CURB_Z - 0.18],
        }).add(new THREE.SphereGeometry(0.075, 12, 8), STEEL, {
          position: [x, 0.9, CURB_Z - 0.18],
        });
      }
    return b.build();
  }, []);
  return (
    <>
      <primitive object={bollards} />
      {KIT.map((k) => (
        <Scatter
          key={k.model}
          url={`/models/street/${k.model}.glb`}
          spots={k.spots}
        />
      ))}
    </>
  );
}
