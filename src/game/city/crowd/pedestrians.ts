// People on the city sidewalks have their own clear routes and occasional
// stops. Each routine is a pure function of wall time, so streaming and
// late joins do not restart it.
// The renderer draws only the few nearest the player.
import { quietAt } from "../weather/weather.ts";
import type { Look } from "../../avatar/look.ts";
import { rand, streetLook } from "./streetLook.ts";
import { naturalPace } from "../../dance/clips.ts";
import { NPC_GAITS, gaitOf } from "../../avatar/gaits.ts";
import type { Vec2 } from "../../core/walk.ts";
import type { LandKind } from "../../venues/outdoors/creatures.ts";
import { neighborhoodAt } from "../cells.ts";
import { PARK, PARK_FOUNTAIN } from "../park/park.ts";
import { daylightAt } from "../weather/daylight.ts";
import { SHOP_Z1 } from "../buildings/boardwalk.ts";
import { CHAT_GROUPS, huddleReach } from "./chatGroups.ts";
import {
  circleVsSolidMtv,
  queryNearbySolids,
  type SolidVolume,
} from "../../core/solids.ts";
import { CITY_SOLIDS } from "../citySolids.ts";
import { BUS_STOPS } from "../traffic/transit.ts";
import { QUEUE_SPOTS } from "./queues.ts";
import { isBlocked } from "../../area.ts";
import {
  BUILDINGS,
  CITY_AREA,
  CITY_SURFACES,
  SQUARE_BUS_STOP,
} from "../layout.ts";

/** One sidewalk walker's whole routine: a reserved straight route she paces
 * to and fro at a steady speed, with an optional pause. */
export type Pedestrian = {
  /** The route she paces: from `a` to `b` (city meters), in a lane picked to
   * clear furniture, queues, chat groups and other walkers' routes. */
  a: Vec2;
  b: Vec2;
  /** Bounds of the walkable strip: min/max x, then min/max z. */
  bounds: readonly [number, number, number, number];
  /** Walking speed in meters per second (cyclists are faster). */
  speed: number;
  /** Seconds into her walk at time 0. */
  start: number;
  look: Look;
  /** A dog trotting beside her (the park's dog walkers). */
  dog?: LandKind;
  /** 0..1: she stays out later than those with lower numbers (see pedestrianOut). */
  night: number;
  schedule: "commuter" | "recreation" | "nightlife" | "regular";
  /** A cyclist on the boardwalk's deck: drawn as a rider on a bicycle, not a doll. */
  bike?: true;
  /** A pause on the outward leg of the route, at a real place when possible. */
  stop?: PedestrianStop;
  /** Body height on the avatar's 0..100 slider (12 to 88 here). */
  height?: number;
};

/** What a paused walker is doing: on the phone, browsing a shop, at the
 * fountain or waiting for transit. */
type Activity = "phone" | "shop" | "fountain" | "transit";
/** A pause `distance` meters along the route from `a`, lasting `seconds`,
 * facing `target` when it is a real place. */
type PedestrianStop = {
  kind: Activity;
  distance: number;
  seconds: number;
  target?: Vec2;
};

/** Where a walker is and which way she faces (yaw 0 faces +z, south); `activity` is set while she is paused. */
export type PedestrianPose = {
  x: number;
  z: number;
  yaw: number;
  activity?: Activity | undefined;
};
/** Which hours-of-day pattern (pedestrianOut) a walker follows. */
function scheduleFor(
  i: number,
  recreation: boolean,
  waterfront: boolean,
  a: Vec2,
  b: Vec2,
): Pedestrian["schedule"] {
  if (recreation) return "recreation";
  const nightlife =
    waterfront ||
    neighborhoodAt([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]) === "nightlife-row";
  const pick = rand(i, 15);
  if (nightlife && pick < 0.6) return "nightlife";
  if (!waterfront && !nightlife && pick < 0.45) return "commuter";
  return "regular";
}

function pick<T>(list: readonly T[], r: number): T {
  return list[Math.min(list.length - 1, Math.floor(r * list.length))];
}

/** A reserved straight route. Each person owns their entire corridor, so a
 * clock correction, a pause or a different gait cannot make two routes merge. */
type Route = Pick<Pedestrian, "a" | "b">;
/** Meters kept between one walker's corridor and anything else on it. */
const CLEARANCE = 0.76;
/** Meters between the samples checked along a candidate route and between candidate lanes. */
const ROUTE_STEP = 0.25;
/** The shortest route (m) worth a walker. */
const MIN_ROUTE = 20;

/** The gap between intervals [a, b] and [c, d] (0 when they overlap), after the bounds are sorted. */
function axisGap(a: number, b: number, c: number, d: number): number {
  return Math.max(a - d, c - b, 0);
}

const nearbySolids: SolidVolume[] = [];
const solidMtv = { x: 0, z: 0, depth: 0 };
const noSolids: readonly SolidVolume[] = [];

/** Whether a body of `radius` at `point` touches a city solid or one of the
 * `dynamics` (a parked car) at walking height. */
export function solidOnRoute(
  point: Vec2,
  radius = 0.35,
  dynamics: readonly SolidVolume[] = noSolids,
): boolean {
  queryNearbySolids(
    CITY_SOLIDS,
    dynamics,
    point[0],
    point[1],
    radius,
    nearbySolids,
  );
  return nearbySolids.some(
    (s) =>
      s.baseY < 1.8 &&
      s.topY > 0.3 &&
      circleVsSolidMtv(point[0], point[1], radius, s, solidMtv),
  );
}

/** Finds the longest unblocked straight run on the strip `bounds`, trying lanes
 * nearest `desired` first, and returns it (or null when none reaches
 * MIN_ROUTE). Blocked means a wall, solid, queue spot, chat group or another
 * reserved route in `others`. */
function reserveRoute(
  bounds: Pedestrian["bounds"],
  along: boolean,
  desired: number,
  boardwalk: boolean,
  others: readonly Route[],
): Route | null {
  const [x0, x1, z0, z1] = bounds;
  const [lo, hi, side, far] = along ? [x0, x1, z0, z1] : [z0, z1, x0, x1];
  // The open part of the deck is between its two rows of street furniture.
  const min = side + (boardwalk ? 3 : 0.45);
  const max = boardwalk ? Math.min(far - 0.45, SHOP_Z1 + 9) : far - 0.45;
  const lanes = [desired];
  for (let lane = min; lane <= max; lane += ROUTE_STEP) lanes.push(lane);
  lanes.sort((a, b) => Math.abs(a - desired) - Math.abs(b - desired));
  const near = others.filter(
    (r) =>
      axisGap(x0, x1, r.a[0], r.b[0]) < CLEARANCE &&
      axisGap(z0, z1, r.a[1], r.b[1]) < CLEARANCE,
  );
  const queues = QUEUE_SPOTS.filter(
    ({ x, z }) => x > x0 - 1 && x < x1 + 1 && z > z0 - 1 && z < z1 + 1,
  );
  const conversations = CHAT_GROUPS.filter(
    ({ at: [x, z] }) => x > x0 - 2 && x < x1 + 2 && z > z0 - 2 && z < z1 + 2,
  );
  let best: Route | null = null;
  let bestLength = MIN_ROUTE - ROUTE_STEP;
  for (const lane of lanes) {
    if (lane < min || lane > max) continue;
    let start = lo + 1;
    for (let at = start; at <= hi - 1; at += ROUTE_STEP) {
      const point: Vec2 = along ? [at, lane] : [lane, at];
      const blocked =
        isBlocked(CITY_AREA, point) ||
        solidOnRoute(point) ||
        queues.some(
          ({ x, z }) =>
            Math.hypot(x - point[0], z - point[1]) < CLEARANCE + ROUTE_STEP / 2,
        ) ||
        conversations.some(
          ({ at: [x, z], looks }) =>
            Math.hypot(x - point[0], z - point[1]) <
            huddleReach(looks.length === 2 ? 2 : looks.length === 3 ? 3 : 4) +
              ROUTE_STEP / 2,
        ) ||
        near.some(
          (r) =>
            Math.hypot(
              axisGap(point[0], point[0], r.a[0], r.b[0]),
              axisGap(point[1], point[1], r.a[1], r.b[1]),
            ) <
            CLEARANCE + ROUTE_STEP / 2,
        );
      if (blocked) {
        start = at + ROUTE_STEP;
      } else if (at - start > bestLength) {
        best = { a: along ? [start, lane] : [lane, start], b: point };
        bestLength = at - start;
      }
    }
    if (bestLength >= hi - lo - 2 - ROUTE_STEP) break;
  }
  return best;
}

/** Places a walker may stop at: the fountain, bus stops and boardwalk shops, with how near (m) her route must pass. */
const destinations: readonly { kind: Activity; target: Vec2; reach: number }[] =
  [
    { kind: "fountain", target: [PARK_FOUNTAIN.x, PARK_FOUNTAIN.z], reach: 10 },
    { kind: "transit", target: SQUARE_BUS_STOP, reach: 9 },
    ...BUS_STOPS.map(({ at }) => ({
      kind: "transit" as const,
      target: at,
      reach: 8,
    })),
    ...BUILDINGS.filter((b) => b.id.startsWith("boardwalk-shop-")).map((b) => ({
      kind: "shop" as const,
      target: [
        b.footprint.reduce((sum, [x]) => sum + x, 0) / b.footprint.length,
        SHOP_Z1,
      ] as const,
      reach: 6.5,
    })),
  ];

/** The pause for a route: at the nearest destination it passes, else now and then a phone call. */
function stopFor(route: Route, i: number): PedestrianStop | undefined {
  const { a, b } = route;
  const dx = b[0] - a[0];
  const dz = b[1] - a[1];
  const length = Math.hypot(dx, dz);
  let near = Infinity;
  let stop: PedestrianStop | undefined;
  for (const { kind, target, reach } of destinations) {
    // Keep a little walking space before the turn at either end.
    const along = ((target[0] - a[0]) * dx + (target[1] - a[1]) * dz) / length;
    const distance = Math.min(length - 2, Math.max(2, along));
    const gap = Math.hypot(
      target[0] - a[0] - (dx * distance) / length,
      target[1] - a[1] - (dz * distance) / length,
    );
    if (gap < near && gap < reach) {
      near = gap;
      stop = { kind, distance, target, seconds: 7 + rand(i, 18) * 6 };
    }
  }
  if (stop && (stop.kind !== "shop" || rand(i, 17) < 0.4)) return stop;
  return rand(i, 17) < 0.32
    ? {
        kind: "phone",
        distance: length * (0.23 + rand(i, 19) * 0.54),
        seconds: 5 + rand(i, 18) * 4,
      }
    : undefined;
}

/** Gives a route its walker: gait, speed, schedule, stop and look, all from the seed. */
function dressPedestrian(
  route: Route,
  bounds: Pedestrian["bounds"],
  strip: number,
  slot: number,
  seed: number,
  boardwalk: boolean,
): Pedestrian {
  const { a, b } = route;
  const [x0, x1, z0, z1] = bounds;
  const man = rand(seed, 9) < 0.4;
  const inPark =
    x0 >= PARK.x0 && x1 <= PARK.x1 && z0 >= PARK.z0 && z1 <= PARK.z1;
  // The first walker on each park path has a dog. The others may jog.
  const walksDog = inPark && slot === 0;
  const jogs = (inPark || boardwalk) && !walksDog && rand(seed, 12) < 0.3;
  const bikes = boardwalk && !jogs && rand(seed, 14) < 0.08;
  const recreation = jogs || bikes || walksDog;
  const schedule = scheduleFor(seed, recreation, boardwalk, a, b);
  const gait = jogs ? "jog" : man ? "stride" : pick(NPC_GAITS, rand(seed, 11));
  const stop = recreation ? undefined : stopFor(route, seed);
  return {
    a,
    b,
    bounds,
    ...(walksDog && { dog: strip % 2 ? "husky" : "shibainu" }),
    // Match the gait clip so feet keep up with the ground at 1x.
    speed: bikes
      ? 3.6 + rand(seed, 2) * 1.2
      : (naturalPace(gaitOf(gait).clip, man) ?? 1.3) *
        (0.95 + rand(seed, 2) * 0.1),
    ...(bikes && { bike: true }),
    start: rand(seed, 3) * (boardwalk ? 80 : 400),
    night: rand(seed, 13),
    schedule,
    ...(stop && { stop }),
    height: Math.round(12 + rand(seed, 67) * 76),
    look: streetLook(seed, {
      man,
      jogs,
      gait,
      commuter: schedule === "commuter",
    }),
  };
}

/** Routes reserved so far; each new walker checks them. */
const routes: Route[] = [];

/** About one pedestrian per 40 m of sidewalk, on every long strip. */
export const PEDESTRIANS: readonly Pedestrian[] = CITY_SURFACES.filter(
  (s) => s.kind === "sidewalk" || s.kind === "boardwalk",
).flatMap((s, si) => {
  const xs = s.polygon.map(([x]) => x);
  const zs = s.polygon.map(([, z]) => z);
  const [x0, x1, minZ, z1] = [
    Math.min(...xs),
    Math.max(...xs),
    Math.min(...zs),
    Math.max(...zs),
  ];
  // strollers keep to the open deck, in front of the storefronts
  const boardwalk = s.kind === "boardwalk";
  const z0 = boardwalk ? Math.max(minZ, SHOP_Z1) : minZ;
  // the gaps between storefronts are no strips to walk: they have no depth left
  if (boardwalk && z1 - z0 < 2) return [];
  const along = x1 - x0 >= z1 - z0;
  const length = along ? x1 - x0 : z1 - z0;
  if (length < 30) return [];
  // the deck is the city's promenade: a walker every 12 m, the rest every 40
  const count = Math.max(1, Math.round(length / (boardwalk ? 12 : 40)));
  return Array.from({ length: count }, (_, k) => k).flatMap(
    (k): Pedestrian[] => {
      const i = si * 100 + k;
      // lanes keep to the middle of the strip, clear of lamps at its edge
      // (on the deck: the stretch just south of the middle, clear of benches and carts)
      const lane = boardwalk ? 0.2 + rand(i, 1) * 0.45 : 0.3 + rand(i, 1) * 0.4;
      // The promenade is long enough to give each neighborhood its own strollers.
      const section = Math.floor(k / 5) * 5;
      const bounds: Pedestrian["bounds"] = boardwalk
        ? [
            x0 + (section / count) * length,
            x0 + (Math.min(section + 5, count) / count) * length,
            z0,
            z1,
          ]
        : [x0, x1, z0, z1];
      const route = reserveRoute(
        bounds,
        along,
        along ? z0 + (z1 - z0) * lane : x0 + (x1 - x0) * lane,
        boardwalk,
        routes,
      );
      if (!route) return [];
      routes.push(route);
      return [dressPedestrian(route, bounds, si, k, i, boardwalk)];
    },
  );
});

/** Where pedestrian `p` is at `time` seconds: pacing a to b and back. */
export function pedestrianAt(
  p: Pedestrian,
  time: number,
  out: PedestrianPose = { x: 0, z: 0, yaw: 0 },
): PedestrianPose {
  const dx = p.b[0] - p.a[0];
  const dz = p.b[1] - p.a[1];
  const length = Math.hypot(dx, dz);
  if (length === 0 || p.speed === 0) {
    out.x = p.a[0];
    out.z = p.a[1];
    out.yaw = Math.atan2(dx, dz);
    out.activity = undefined;
    return out;
  }
  const stop = p.stop;
  const lap = (length * 2) / p.speed + (stop?.seconds ?? 0);
  const phase = (((p.start + time) % lap) + lap) % lap;
  let d = phase * p.speed;
  out.activity = undefined;
  if (stop && d >= stop.distance) {
    if (d < stop.distance + stop.seconds * p.speed) {
      d = stop.distance;
      out.activity = stop.kind;
    } else d -= stop.seconds * p.speed;
  }
  const forward = d <= length;
  const t = forward ? d / length : 2 - d / length;
  out.x = p.a[0] + dx * t;
  out.z = p.a[1] + dz * t;
  out.yaw =
    out.activity && stop?.target
      ? Math.atan2(stop.target[0] - out.x, stop.target[1] - out.z)
      : forward
        ? Math.atan2(dx, dz)
        : Math.atan2(-dx, -dz);
  return out;
}

/** Whether she is out at `hour` (0..24): everyone by day, a quarter of the
 * crowd after dark and fewer still at 4 a.m. */
export function pedestrianOut(p: Pedestrian, hour: number): boolean {
  const neon = daylightAt(hour).neon;
  const quiet = quietAt(hour);
  if (p.schedule === "recreation") return p.night >= neon;
  if (p.schedule === "commuter") {
    const morning = Math.min(1, (hour - 6.5) * 2, (10.5 - hour) * 2);
    const evening = Math.min(1, (hour - 15.5) * 2, (19.5 - hour) * 2);
    const rush = Math.max(0, morning, evening);
    return p.night >= (1 - rush) * Math.max(0.35, 0.95 * neon + 0.05 * quiet);
  }
  if (p.schedule === "nightlife") return p.night >= 0.4 * neon + 0.52 * quiet;
  return p.night >= 0.75 * neon + 0.18 * quiet;
}

/** Reused pose so selecting nearby walkers allocates nothing. */
const scratch: PedestrianPose = { x: 0, z: 0, yaw: 0 };

/** The indices of the `count` pedestrians nearest `at` at `time`, within
 * `radius` meters, nearest first. */
export function nearestPedestrians(
  at: Vec2,
  time: number,
  count: number,
  radius: number,
  hour?: number,
  /** Whether cyclists count: the dolls skip them, the far crowd draws them. */
  bikes = false,
  /** A live pose for pedestrians whose path has been interrupted or
   * displaced; `held` keeps her selectable outside her hours. */
  position?: (
    index: number,
  ) => { x: number; z: number; held?: boolean } | undefined,
): number[] {
  const near: { i: number; d: number }[] = [];
  PEDESTRIANS.forEach((p, i) => {
    if (p.bike && !bikes) return;
    const actual = position?.(i);
    if (!actual?.held && hour !== undefined && !pedestrianOut(p, hour)) return;
    if (actual) {
      const d = Math.hypot(actual.x - at[0], actual.z - at[1]);
      if (d <= radius) near.push({ i, d });
      return;
    }
    // cheap reject: her whole strip is out of range
    const cx = (p.a[0] + p.b[0]) / 2;
    const cz = (p.a[1] + p.b[1]) / 2;
    const half = Math.hypot(p.b[0] - p.a[0], p.b[1] - p.a[1]) / 2;
    if (Math.hypot(cx - at[0], cz - at[1]) - half > radius) return;
    const pose = pedestrianAt(p, time, scratch);
    const d = Math.hypot(pose.x - at[0], pose.z - at[1]);
    if (d <= radius) near.push({ i, d });
  });
  return near
    .sort((a, b) => a.d - b.d)
    .slice(0, count)
    .map((n) => n.i);
}
