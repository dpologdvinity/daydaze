// Deterministic city seats generated from FURNITURE (bench, boardbench,
// picnic-table, chaise), plus city solid-aware approach adjustment moved out
// of seats.ts so Overlay's initial chunk does not pull in CITY_SOLIDS.
// Pure; no React or three.js.

import { areaOf, BODY_RADIUS, isBlocked } from "../area.ts";
import { portalAt } from "../portals.ts";
import { ROOMS } from "../rooms.ts";
import { openApproach, walkClear } from "../core/seatApproach.ts";
import { seatsIn, type Seat } from "../seats.ts";
import {
  BODY_HEIGHT,
  KNEE_HEIGHT,
  circleVsSolidMtv,
  queryNearbySolids,
  type SolidVolume,
} from "../core/solids.ts";
import { pointInPolygon, type Vec2 } from "../core/walk.ts";
import { CITY_SOLIDS } from "./citySolids.ts";
import { FURNITURE } from "./street/dressing.ts";
import { groundHeightAt } from "./buildings/ground.ts";
import { WALK_IN_SEATS } from "./buildings/walkInSeats.ts";

/** Props mounted at or above this height (m) never emit ground-level seats. */
const ELEVATED_Y = 1.5;
/** Bench seat cushion height at scale 1 (matches art/street/build_street.py). */
const BENCH_SEAT_HEIGHT = 0.46;
/** Along-bench slot offsets (m) for 1.8 m benches (matches SQUARE_BENCHES). */
const BENCH_SLOTS: readonly number[] = [-0.5, 0.5];
/** Walk-up distance (m) in front of a bench slot. */
const BENCH_APPROACH = 0.5;
/** Picnic-table bench plank height (m) at scale 1. */
const PICNIC_SEAT_HEIGHT = 0.48;
/** Lateral seat offsets (m) along each side of a picnic table. */
const PICNIC_SLOT_XS: readonly number[] = [-0.55, 0.55];
/** Bench distance (m) from a picnic table's center line along local z. */
const PICNIC_SIDE_Z = 0.71;
/** Outward walk-up distance (m) behind a picnic bench: 0.71 + 0.60 = 1.31 m > 0.887 + 0.35 (1.237 m). */
const PICNIC_APPROACH = 0.6;
/** Chaise lounge deck height (m) at scale 1 (measured from beach/chaise.glb). */
const CHAISE_SEAT_HEIGHT = 0.48;
/** Side walk-up offset (m) for a chaise, clear of its hz = 0.492 m frame. */
const CHAISE_APPROACH = 0.75;
/**
 * Maximum local +z front extent (m) for a bench/chaise backing solid so the
 * front-side seat trigger (half-extent 0.30 m) intercepts before solid MTV.
 */
const SEAT_BACK_FRONT_Z = 0.18;

/** One or more seats per seatable furniture spot: two slots per bench, four
 * per picnic table (two benches, two seats each), one lying seat per chaise.
 * A spot's local +z is its facing `(sin yaw, cos yaw)` (+z is south, so yaw 0
 * faces south) and local +x is `(cos yaw, -sin yaw)`. Seat ids are
 * `furn-seat-<furniture index>-<slot>`. */
function buildCityFurnitureSeats(): readonly Seat[] {
  const out: Seat[] = [];
  for (let i = 0; i < FURNITURE.length; i++) {
    const spot = FURNITURE[i];
    if ((spot.y ?? 0) >= ELEVATED_Y) continue;
    const s = spot.scale;
    const fx = Math.sin(spot.yaw);
    const fz = Math.cos(spot.yaw);
    // Local +x rotated by spot.yaw maps to (cos(yaw), -sin(yaw)).
    const rx = Math.cos(spot.yaw);
    const rz = -Math.sin(spot.yaw);

    if (spot.kind === "bench" || spot.kind === "boardbench") {
      for (let k = 0; k < BENCH_SLOTS.length; k++) {
        const along = BENCH_SLOTS[k] * s;
        const at: Vec2 = [spot.x + rx * along, spot.z + rz * along];
        out.push({
          id: `furn-seat-${i}-${k}`,
          room: "city",
          at,
          height: BENCH_SEAT_HEIGHT * s,
          yaw: spot.yaw,
          approach: [at[0] + fx * BENCH_APPROACH, at[1] + fz * BENCH_APPROACH],
        });
      }
      continue;
    }

    if (spot.kind === "picnic-table") {
      let slot = 0;
      for (const side of [-1, 1] as const) {
        const lz = side * PICNIC_SIDE_Z * s;
        // Face inward toward the table center line.
        const seatYaw = side < 0 ? spot.yaw : spot.yaw + Math.PI;
        const sfx = Math.sin(seatYaw);
        const sfz = Math.cos(seatYaw);
        for (const baseLx of PICNIC_SLOT_XS) {
          const lx = baseLx * s;
          const at: Vec2 = [
            spot.x + rx * lx + fx * lz,
            spot.z + rz * lx + fz * lz,
          ];
          out.push({
            id: `furn-seat-${i}-${slot++}`,
            room: "city",
            at,
            height: PICNIC_SEAT_HEIGHT * s,
            yaw: seatYaw,
            approach: [
              at[0] - sfx * PICNIC_APPROACH,
              at[1] - sfz * PICNIC_APPROACH,
            ],
          });
        }
      }
      continue;
    }

    if (spot.kind === "chaise") {
      const at: Vec2 = [spot.x, spot.z];
      out.push({
        id: `furn-seat-${i}-0`,
        room: "city",
        at,
        height: CHAISE_SEAT_HEIGHT * s,
        yaw: spot.yaw,
        approach: [at[0] + fx * CHAISE_APPROACH, at[1] + fz * CHAISE_APPROACH],
        lie: true,
      });
    }
  }
  return out;
}

/** City seats generated deterministically from FURNITURE benches, picnic tables, and chaises. */
export const CITY_FURNITURE_SEATS: readonly Seat[] = buildCityFurnitureSeats();

// Shared scratch buffers so approach checks allocate nothing per call; the
// city has no moving solids at planning time.
const EMPTY_DYNAMICS: readonly SolidVolume[] = [];
const _cityNearby: SolidVolume[] = [];
const _cityMtv = { x: 0, z: 0, depth: 0 };

/** Whether a standing body at `p` hits a static city solid between knee and
 * head height above the ground there; seat solids are ignored, since the seat
 * itself is where she is headed. */
function blockedByCitySolids(p: Vec2): boolean {
  const floorY = groundHeightAt(p[0], p[1]);
  const bandMin = floorY + KNEE_HEIGHT;
  const bandMax = floorY + BODY_HEIGHT;
  const count = queryNearbySolids(
    CITY_SOLIDS,
    EMPTY_DYNAMICS,
    p[0],
    p[1],
    BODY_RADIUS,
    _cityNearby,
  );
  for (let i = 0; i < count; i++) {
    const solid = _cityNearby[i];
    if (solid.role === "seat") continue;
    if (solid.topY <= bandMin || solid.baseY >= bandMax) continue;
    if (circleVsSolidMtv(p[0], p[1], BODY_RADIUS, solid, _cityMtv)) return true;
  }
  return false;
}

/**
 * Converts a furniture `role: "seat"` solid (bench, boardbench, chaise) into a
 * `role: "solid"` backing/frame collider keeping its full width, back edge, and
 * topY while recessing its front face behind the per-slot seat trigger so
 * front approaches sit and back/side approaches are solidly blocked.
 */
export function seatBackingSolidOf(solid: SolidVolume): SolidVolume {
  if (solid.shape.kind !== "obb" || !solid.seatFacing) {
    return {
      id: solid.id,
      shape: solid.shape,
      baseY: solid.baseY,
      topY: solid.topY,
      role: "solid",
      climbable: solid.climbable,
    };
  }
  const { shape, seatFacing } = solid;
  const frontZ = Math.min(shape.hz, SEAT_BACK_FRONT_Z);
  const newHz = (shape.hz + frontZ) / 2;
  const offsetZ = (frontZ - shape.hz) / 2;
  return {
    id: `${solid.id}-back`,
    shape: {
      kind: "obb",
      cx: shape.cx + seatFacing[0] * offsetZ,
      cz: shape.cz + seatFacing[1] * offsetZ,
      hx: shape.hx,
      hz: newHz,
      yaw: shape.yaw,
    },
    baseY: solid.baseY,
    topY: solid.topY,
    role: "solid",
    climbable: solid.climbable,
  };
}

/** Moves city seat approaches clear of CITY_SOLIDS (non-seat obstacles) and room blockers. */
export function withCityOpenApproach(seats: readonly Seat[]): Seat[] {
  const area = areaOf(ROOMS.city);
  return seats.map((s) => {
    if (s.room !== "city") return s;
    const others = seats.filter((o) => o !== s).map((o) => o.at);
    const stand = (p: Vec2): boolean =>
      pointInPolygon(ROOMS.city.walkable, p) &&
      !isBlocked(area, p) &&
      !portalAt(area, p) &&
      !blockedByCitySolids(p);
    if (s.lie) {
      const far: Vec2 = [
        2 * s.at[0] - s.approach[0],
        2 * s.at[1] - s.approach[1],
      ];
      const side = [s.approach, far].find(stand);
      return side ? { ...s, approach: side } : s;
    }
    const clearFrom = s.approach;
    const canStandFrom = stand(clearFrom);
    const approach = openApproach(
      s.at,
      s.yaw,
      others,
      canStandFrom ? (p) => stand(p) && walkClear(clearFrom, p, stand) : stand,
    );
    return approach ? { ...s, approach } : s;
  });
}

/** All interactive seats in the city (square, park, furniture, and walk-in interiors). */
export const CITY_ALL_SEATS: readonly Seat[] = [
  ...withCityOpenApproach([...seatsIn("city"), ...CITY_FURNITURE_SEATS]),
  ...WALK_IN_SEATS,
];
