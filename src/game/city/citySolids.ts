// Static 3D solid volumes for the city: derived from CITY_AREA.blockers
// (left untouched), FURNITURE, CLUTTER, and ground-level STREET_FURNITURE.
// Skips elevated props (y >= 1.5), role: "skip" kinds, and archway centers
// while emitting side-pillar cylinders for role: "arch". Pure; no React or three.js.

import { BODY_RADIUS } from "../core/areaTypes.ts";
import {
  BODY_HEIGHT,
  KNEE_HEIGHT,
  circleVsSolidMtv,
  type SolidVolume,
} from "../core/solids.ts";
import { CLUTTER } from "./buildings/clutter.ts";
import { FURNITURE } from "./street/dressing.ts";
import type { FurnitureSpot } from "./street/furniture.ts";
import { groundHeightAt } from "./buildings/ground.ts";
import { CITY_AREA, SQUARE_BENCHES, SQUARE_BENCH_HEIGHT } from "./layout.ts";
import { FURNITURE_SOLIDS } from "./solidDimensions.ts";
import { STREET_FURNITURE } from "./street/vegetation.ts";
import { WALK_INS } from "./buildings/walkIns.ts";

/** Props mounted at or above this height (m) never emit ground-level solids. */
const ELEVATED_Y = 1.5;
/** Local -z pivot offset of `hedge.glb` (spans z = [-1, 0], center at -0.50). */
const HEDGE_CENTER_Z = -0.5;
/** Sample distances along walk-in aperture normals to keep clutter out of doorways. */
const DOOR_CLEAR_SAMPLES: readonly number[] = [-0.5, 0, 0.5, 1, 1.5, 2];

/** Scratch push-out vector, reused so the check allocates nothing. */
const _doorMtv = { x: 0, z: 0, depth: 0 };

/** Whether `solid` would stand in a walk-in venue's doorway: a body-height
 * circle at any of DOOR_CLEAR_SAMPLES along the aperture normal (m from the
 * door center, negative inside) overlaps it. */
function blocksWalkInDoorway(solid: SolidVolume): boolean {
  for (let i = 0; i < WALK_INS.length; i++) {
    const { center, normal } = WALK_INS[i].aperture;
    for (let k = 0; k < DOOR_CLEAR_SAMPLES.length; k++) {
      const d = DOOR_CLEAR_SAMPLES[k];
      const px = center[0] + normal[0] * d;
      const pz = center[1] + normal[1] * d;
      const floorY = groundHeightAt(px, pz);
      if (
        solid.topY <= floorY + KNEE_HEIGHT ||
        solid.baseY >= floorY + BODY_HEIGHT
      ) {
        continue;
      }
      if (circleVsSolidMtv(px, pz, BODY_RADIUS, solid, _doorMtv)) return true;
    }
  }
  return false;
}

/** Appends a solid for each spot in `spots` (ids `<prefix>-<index>-<kind>`):
 * a cylinder or oriented box from FURNITURE_SOLIDS scaled by the spot, two
 * pillars for an arch, nothing for a `skip` kind. With `skipDoorways`, solids
 * that block a walk-in doorway are dropped. */
function appendSpotSolids(
  out: SolidVolume[],
  spots: readonly FurnitureSpot[],
  prefix: string,
  skipDoorways: boolean,
): void {
  for (let i = 0; i < spots.length; i++) {
    const spot = spots[i];
    if ((spot.y ?? 0) >= ELEVATED_Y) continue;
    const dim = FURNITURE_SOLIDS[spot.kind];
    if (!dim || dim.role === "skip") continue;

    const id = `${prefix}-${i}-${spot.kind}`;

    if (dim.role === "arch") {
      const baseY = spot.y ?? groundHeightAt(spot.x, spot.z);
      const topY = baseY + dim.height * spot.scale;
      const pillarR = dim.hz * spot.scale;
      const offset = Math.max(pillarR, dim.hx * spot.scale - pillarR);
      // Local +x rotated by spot.yaw maps to (cos(yaw), -sin(yaw)).
      const rx = Math.cos(spot.yaw);
      const rz = -Math.sin(spot.yaw);
      for (const side of [-1, 1] as const) {
        out.push({
          id: `${id}-${side < 0 ? "l" : "r"}`,
          shape: {
            kind: "cylinder",
            cx: spot.x + rx * offset * side,
            cz: spot.z + rz * offset * side,
            r: pillarR,
          },
          baseY,
          topY,
          role: "solid",
          climbable: false,
        });
      }
      continue;
    }

    const cx =
      spot.kind === "hedge"
        ? spot.x + Math.sin(spot.yaw) * HEDGE_CENTER_Z * spot.scale
        : spot.x;
    const cz =
      spot.kind === "hedge"
        ? spot.z + Math.cos(spot.yaw) * HEDGE_CENTER_Z * spot.scale
        : spot.z;
    const baseY = spot.y ?? groundHeightAt(cx, cz);
    const topY = baseY + dim.height * spot.scale;
    const shape =
      dim.kind === "cylinder"
        ? ({
            kind: "cylinder",
            cx,
            cz,
            r: dim.r * spot.scale,
          } as const)
        : ({
            kind: "obb",
            cx,
            cz,
            hx: dim.hx * spot.scale,
            hz: dim.hz * spot.scale,
            yaw: spot.yaw,
          } as const);

    const solid: SolidVolume =
      dim.role === "seat"
        ? {
            id,
            shape,
            baseY,
            topY,
            role: "seat",
            climbable: dim.climbable,
            seatId: id,
            seatFacing: [Math.sin(spot.yaw), Math.cos(spot.yaw)],
          }
        : {
            id,
            shape,
            baseY,
            topY,
            role: "solid",
            climbable: dim.climbable,
          };

    if (skipDoorways && blocksWalkInDoorway(solid)) continue;
    out.push(solid);
  }
}

/** Builds CITY_SOLIDS: every walk blocker as an unbounded poly, the plaza
 * benches (plank plus back rest), then furniture, clutter and street greenery. */
function buildCitySolids(): readonly SolidVolume[] {
  const out: SolidVolume[] = [];

  for (let i = 0; i < CITY_AREA.blockers.length; i++) {
    out.push({
      id: `blocker-${i}`,
      shape: { kind: "poly", points: CITY_AREA.blockers[i] },
      baseY: 0,
      topY: Infinity,
      role: "solid",
      climbable: false,
    });
  }

  // The square's own bench meshes are separate from the furniture batches.
  for (const [
    i,
    {
      at: [x, z],
      yaw,
    },
  ] of SQUARE_BENCHES.entries()) {
    const baseY = groundHeightAt(x, z);
    out.push(
      {
        id: `square-bench-plank-${i}`,
        shape: { kind: "obb", cx: x, cz: z, hx: 0.9, hz: 0.225, yaw },
        baseY,
        topY: baseY + SQUARE_BENCH_HEIGHT,
        role: "solid",
        climbable: false,
      },
      {
        id: `square-bench-back-${i}`,
        shape: {
          kind: "obb",
          cx: x - Math.sin(yaw) * 0.22,
          cz: z - Math.cos(yaw) * 0.22,
          hx: 0.9,
          hz: 0.03,
          yaw,
        },
        baseY: baseY + SQUARE_BENCH_HEIGHT,
        topY: baseY + 0.92,
        role: "solid",
        climbable: false,
      },
    );
  }

  appendSpotSolids(out, FURNITURE, "furn", false);
  // Skip procedural street clutter that landed directly inside a walk-in doorway.
  appendSpotSolids(out, CLUTTER, "clutter", true);
  appendSpotSolids(out, STREET_FURNITURE, "veg", false);

  return out;
}

/** All static 3D solids in the city (excluding moving traffic and parked cars). */
export const CITY_SOLIDS: readonly SolidVolume[] = buildCitySolids();
