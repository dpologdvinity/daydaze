// The courses and rules for Uptown Park's on-foot games: five short rounds
// (Fountain Dash, Petal Hunt, Lantern Memory, Firefly Chase, Stoplight
// Sprint) played by walking through named points on the lawns. Pure state
// machines over (time in ms, avatar x, y, z): the client samples the avatar
// each frame (`stepFieldGame`) and publishes only when the round changes.
// Courses, limits and scoring live here; the scene draws the beacons.
import { GROUND, inPark } from "./park.ts";

/** Where the games are started: the park's gate on the north-south path (x, z in m). */
export const FIELD_GATE = { id: "field-gate", x: 254, z: -279 };
/** How close (m) she must come to a point to touch it. */
export const FIELD_REACH = 1.6;
/** Radius (m) of the firefly's orbit round its center point. */
export const CHASE_RADIUS = 2.5;

/** The named points on the lawns that courses are made of (x, z in meters;
 * the last four are the lanterns). */
export const FIELD_POINTS = [
  { id: "lawn", x: 264, z: -275, label: "East lawn" },
  { id: "picnic", x: 279, z: -279, label: "Picnic lawn" },
  { id: "rink", x: 286, z: -288.5, label: "Rink path" },
  { id: "east-path", x: 269, z: -288.5, label: "Dog park bend" },
  { id: "fountain-east", x: 260, z: -285, label: "Fountain east" },
  { id: "fountain-west", x: 248, z: -284, label: "Fountain west" },
  { id: "market", x: 242, z: -288.5, label: "Market path" },
  { id: "pond-path", x: 229, z: -288.5, label: "Pond path" },
  { id: "entry", x: 254, z: -272, label: "Park Avenue path" },
  { id: "shell", x: 236, z: -277, label: "Beside the bandstand" },
  { id: "pond", x: 215, z: -298.5, label: "West of the duck pond" },
  {
    id: "north",
    x: 254,
    z: -308,
    label: "North path, between the market and the dog park",
  },
  { id: "diamond", x: 246, z: -275, label: "Diamond" },
  { id: "cube", x: 249, z: -282, label: "Cube" },
  { id: "prism", x: 259, z: -281, label: "Pyramid" },
  { id: "orb", x: 259, z: -272, label: "Orb" },
] as const;

/** One of FIELD_POINTS. */
export type FieldPoint = (typeof FIELD_POINTS)[number];
type PointId = FieldPoint["id"];
const POINTS_BY_ID = new Map(FIELD_POINTS.map((point) => [point.id, point]));

/** The games: display name, rules text and time limit in milliseconds (Infinity: untimed). */
export const FIELD_GAMES = {
  dash: {
    name: "Fountain Dash",
    rules: "Race through eight gates in order. Follow the tall gold beacon.",
    limit: 65_000,
  },
  hunt: {
    name: "Petal Hunt",
    rules: "Follow the clues and walk over five glowing petals in any order.",
    limit: Infinity,
  },
  memory: {
    name: "Lantern Memory",
    rules:
      "Study the lanterns, then retrace their order on foot. Three wrong turns end the round.",
    limit: Infinity,
  },
  chase: {
    name: "Firefly Chase",
    rules:
      "Catch four drifting fireflies. Follow each moving ring and run through it.",
    limit: 80_000,
  },
  stoplight: {
    name: "Stoplight Sprint",
    rules:
      "Reach each post on green. Freeze on red. Three faults end the round.",
    limit: 60_000,
  },
} as const;

/** A game id (dash, hunt, memory, chase or stoplight). */
export type FieldGame = keyof typeof FIELD_GAMES;

/** The four lanterns, in the points' own ids. */
const LANTERNS = ["diamond", "cube", "prism", "orb"] as const;
/** The order the lanterns must be retraced in, one per round (indexes into LANTERNS). */
const MEMORY_ORDERS = [
  [0, 2, 1, 3],
  [2, 0, 3, 1],
  [1, 3, 0, 2],
  [3, 1, 2, 0],
] as const;

/** The five petals of each Petal Hunt trail, one trail per round. */
const HUNT_TRAILS = [
  ["pond", "north", "shell", "picnic", "rink"],
  ["entry", "east-path", "fountain-west", "market", "pond"],
  ["lawn", "fountain-east", "pond-path", "north", "shell"],
] as const satisfies readonly (readonly PointId[])[];

/** The fixed courses of the other games (points to reach in order; Firefly
 * Chase's are the centers its firefly orbits). */
const ROUTES = {
  dash: [
    "lawn",
    "picnic",
    "rink",
    "east-path",
    "fountain-east",
    "fountain-west",
    "market",
    "pond-path",
  ],
  chase: ["lawn", "rink", "fountain-west", "shell"],
  stoplight: ["entry", "lawn", "picnic", "fountain-east"],
} as const satisfies Partial<Record<FieldGame, readonly PointId[]>>;

/** Faults that end Lantern Memory and Stoplight Sprint. */
const MAX_STRIKES = 3;
/** Stoplight Sprint: the light is green this long (ms) of every CYCLE_MS, then red. */
const GREEN_MS = 4200;
const CYCLE_MS = 6000;
/** Grace (ms) after the light turns red before standing still is checked. */
const STOP_GRACE_MS = 300;
/** Meters she may drift while the light is red before it is a fault. */
const STOP_TOLERANCE = 0.38;

/** How a round ended: finished the course, ran out of time, three strikes, or left the park or her feet. */
export type FieldResult = "finished" | "time" | "strikes" | "left";

/** One round in progress or finished. Immutable: every step returns a new object when something changes. */
export type FieldRun = {
  game: FieldGame;
  /** The points to reach (in order, except the hunt's, which may be any order). */
  route: readonly PointId[];
  /** Millisecond start, or null while Lantern Memory shows its lanterns. */
  startedAt: number | null;
  finishedAt: number;
  result: FieldResult | null;
  /** Points scored so far. */
  count: number;
  /** Bit mask of the petals found (hunt). */
  found: number;
  strikes: number;
  /** The lantern she last touched, so one touch counts once (memory). */
  lastLantern: PointId | undefined;
  /** Where she stood when this red light began, and whether she faulted for it. */
  red: {
    cycle: number;
    x: number;
    y: number;
    z: number;
    fault: boolean;
  } | null;
};

/** The route for `game`; memory and hunt vary by `round`. */
function fieldRoute(game: FieldGame, round: number): readonly PointId[] {
  if (game === "memory") {
    return MEMORY_ORDERS[round % MEMORY_ORDERS.length].map((i) => LANTERNS[i]);
  }
  if (game === "hunt") return HUNT_TRAILS[round % HUNT_TRAILS.length];
  return ROUTES[game];
}

/** A new round of `game` starting at `now` ms (memory waits for `beginMemory`). */
export function startFieldGame(
  game: FieldGame,
  now: number,
  round: number,
): FieldRun {
  return {
    game,
    route: fieldRoute(game, round),
    startedAt: game === "memory" ? null : now,
    finishedAt: 0,
    result: null,
    count: 0,
    found: 0,
    strikes: 0,
    lastLantern: undefined,
    red: null,
  };
}

/** Starts Lantern Memory's clock once she has studied the lanterns. */
export function beginMemory(run: FieldRun, now: number): FieldRun {
  return run.startedAt === null && !run.result
    ? { ...run, startedAt: now }
    : run;
}

/** Stoplight Sprint's light at `now`: go for the green part of each cycle, then stop. */
export function fieldLight(run: FieldRun, now: number): "go" | "stop" {
  const elapsed = Math.max(0, now - (run.startedAt ?? now));
  return elapsed % CYCLE_MS < GREEN_MS ? "go" : "stop";
}

/** Whether petal `index` of the hunt trail has been found. */
export function foundPetal(run: FieldRun, index: number): boolean {
  return (run.found & (1 << index)) !== 0;
}

/** The current checkpoint or center of the firefly's orbit. */
export function activeFieldPoint(run: FieldRun): FieldPoint | undefined {
  return POINTS_BY_ID.get(run.route[run.count]);
}

/** The firefly's angle on its orbit (radians): a turn every ~10.8 s, a quarter turn further for each one caught. */
export function chaseAngle(run: FieldRun, now: number): number {
  return (now - (run.startedAt ?? now)) * 0.00058 + (run.count * Math.PI) / 2;
}

/** Ends the round with `result`. */
function finish(run: FieldRun, result: FieldResult, now: number): FieldRun {
  return { ...run, result, finishedAt: now };
}

/** Adds a strike; the third ends the round. */
function fault(run: FieldRun, now: number): FieldRun {
  const next = { ...run, strikes: run.strikes + 1 };
  return next.strikes === MAX_STRIKES ? finish(next, "strikes", now) : next;
}

/** Counts a point (and the petal mask in the hunt); the last one finishes the round. */
function score(run: FieldRun, now: number, found = run.found): FieldRun {
  const next = { ...run, count: run.count + 1, found };
  return next.count === run.route.length ? finish(next, "finished", now) : next;
}

/** The route point she is touching on foot (not jumping above 0.85 m), if any. */
function touchedPoint(
  route: readonly PointId[],
  x: number,
  y: number,
  z: number,
): PointId | undefined {
  if (Math.abs(y - GROUND) >= 0.85) return undefined;
  for (const point of FIELD_POINTS) {
    if (
      route.includes(point.id) &&
      Math.abs(x - point.x) < FIELD_REACH &&
      (x - point.x) ** 2 + (z - point.z) ** 2 < FIELD_REACH ** 2
    ) {
      return point.id;
    }
  }
  return undefined;
}

/** While the light is red, records where she stood and faults if she moves. */
function stepRedLight(
  run: FieldRun,
  now: number,
  elapsed: number,
  x: number,
  y: number,
  z: number,
): FieldRun {
  if (elapsed % CYCLE_MS < GREEN_MS + STOP_GRACE_MS) return run;
  const cycle = Math.floor(elapsed / CYCLE_MS);
  const red = run.red;
  if (red?.cycle !== cycle) {
    return { ...run, red: { cycle, x, y, z, fault: false } };
  }
  if (
    !red.fault &&
    Math.hypot(x - red.x, y - red.y, z - red.z) > STOP_TOLERANCE
  ) {
    return fault({ ...run, red: { ...red, fault: true } }, now);
  }
  return run;
}

/** Sample the actual avatar position. An unchanged sample returns the same
 * object so the scene only publishes when the round changes. */
export function stepFieldGame(
  run: FieldRun,
  now: number,
  x: number,
  y: number,
  z: number,
  onFoot: boolean,
): FieldRun {
  if (run.result) return run;
  if (!onFoot || !inPark(x, z)) return finish(run, "left", now);
  if (run.startedAt === null) return run;
  const elapsed = now - run.startedAt;
  if (elapsed >= FIELD_GAMES[run.game].limit) return finish(run, "time", now);

  if (run.game === "stoplight" && fieldLight(run, now) === "stop") {
    return stepRedLight(run, now, elapsed, x, y, z);
  }
  if (run.game === "chase") {
    const point = activeFieldPoint(run);
    if (!point || Math.abs(y - GROUND) >= 0.85) return run;
    const angle = chaseAngle(run, now);
    const dx = x - point.x - Math.cos(angle) * CHASE_RADIUS;
    const dz = z - point.z - Math.sin(angle) * CHASE_RADIUS;
    return dx * dx + dz * dz < FIELD_REACH ** 2 ? score(run, now) : run;
  }

  const hit = touchedPoint(run.route, x, y, z);

  if (run.game === "memory") {
    if (hit === run.lastLantern) return run;
    const next = { ...run, lastLantern: hit };
    if (!hit) return next;
    return hit === run.route[run.count] ? score(next, now) : fault(next, now);
  }
  if (run.game === "hunt") {
    const index = hit === undefined ? -1 : run.route.indexOf(hit);
    return index < 0 || foundPetal(run, index)
      ? run
      : score(run, now, run.found | (1 << index));
  }
  return hit === run.route[run.count] ? score(run, now) : run;
}

/** The round's score: petals found, strikes left (memory), else elapsed ms. */
export function fieldResult(run: FieldRun): number {
  if (run.game === "hunt") return run.count;
  if (run.game === "memory") return MAX_STRIKES - run.strikes;
  return run.finishedAt - (run.startedAt ?? run.finishedAt);
}

/** The better of this round and `previous`: a lower time, more strikes left
 * in memory; the hunt (a count) and unfinished rounds are not recorded. */
export function fieldBest(
  run: FieldRun,
  previous: number | undefined,
): number | undefined {
  if (run.result !== "finished" || run.game === "hunt") return previous;
  const result = fieldResult(run);
  if (previous === undefined) return result;
  return run.game === "memory"
    ? Math.max(result, previous)
    : Math.min(result, previous);
}
