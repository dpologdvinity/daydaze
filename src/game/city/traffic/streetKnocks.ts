// What a car does to the people on the street: a walker knocked down by your
// car lands where it threw her, plays her fall and get-up, then walks on from
// where she was hit; a walker who sees a car bearing down notices it after
// about a second (each in her own time) and dodges aside or freezes; and
// bystanders stop and turn to look. Pure and per walker: pedestrians.ts
// keeps her path, this keeps what happened to her on top of it.
// Online, a hit is sent to the room as a street note and replayed on peers
// from the shared clock (streetNote.ts, streetSync.ts). World coordinates
// are meters (x east, z south); a walker's yaw uses the walker convention
// (0 faces +z); times are seconds on the shared clock.

import {
  hitDirection,
  reactionAt,
  startReaction,
  type Playing,
  type ReactionId,
} from "../../social/reactions.ts";
import { yawTowards, type Vec2 } from "../../core/walk.ts";
import { blocksNpcStep, type NpcBody } from "../../core/npcBodies.ts";
import type { SolidVolume } from "../../core/solids.ts";
import { isBlocked, stepInArea } from "../../area.ts";
import { CITY_AREA } from "../layout.ts";
import { hitOutcome, hitReaction, knockback } from "./carHits.ts";
import { hash } from "../hash.ts";
import {
  pedestrianAt,
  solidOnRoute,
  type Pedestrian,
  type PedestrianPose,
} from "../crowd/pedestrians.ts";

/** Seconds she takes, after a fall or a dodge, to drift back onto her line. */
export const RETURN_SECONDS = 2.5;
/** Meters a dodge takes her sideways out of a car's line. */
const DODGE = 1.8;
/** Seconds a dodge's sideways step takes, and how long she stands (as a
 * flinching walker) in the dodge before walking on. */
const DODGE_SECONDS = 0.5;
const DODGE_HOLD = 0.9;
/** Seconds a freeze holds her, facing the car. */
const FREEZE_HOLD = 1.4;
/** Seconds a bystander stands and stares. */
const WATCH_HOLD = 2.5;
/** Seconds a car's throw takes to land her. */
const THROW_SECONDS = 0.4;
/** A car closer than this many seconds from her, in her lane, is a threat. */
const THREAT_SECONDS = 2.5;
/** Half the width of a car's path she counts as "in it", meters. */
const THREAT_HALF_WIDTH = 2;
/** Slower than this (m/s), a car is no threat: it is parking. */
const THREAT_SPEED = 2;
/** A person's radius, for contact, meters. */
const PERSON = 0.3;

/** A car as the street sees it: where it is, its unit heading, its speed. */
export type CarNow = {
  x: number;
  z: number;
  fx: number;
  fz: number;
  speed: number;
};

/** Something that happened to her: when, how long she stopped walking, how
 * far it moved her (and over how long), the way she faced meanwhile and the
 * reaction she played. */
export type StreetEvent = {
  kind: "knock" | "dodge" | "freeze" | "watch";
  /** When it began (clock seconds). */
  at: number;
  /** Seconds she stands still (her walk paused) from `at`; Infinity for a
   * fight watcher until released. After it she drifts back onto her line
   * over RETURN_SECONDS. */
  hold: number;
  /** How far the event moves her off her line, [dx, dz] meters, reached over
   * `pushSeconds` (0 means at once). */
  push: Vec2;
  pushSeconds: number;
  /** Her offset off her line when it began, left by the event before. */
  from: Vec2;
  /** The yaw she holds while stopped, or null to keep her walking heading. */
  yaw: number | null;
  /** The reaction clip playing, or null. */
  play: Playing | null;
};

/** One walker's street state: seconds her walk has lost to stops before the
 * current event, the current event, and when she first saw a threat (NaN:
 * none in sight). */
export type StreetState = {
  /** Seconds of walking lost to finished events; her path clock runs this late. */
  lag: number;
  ev: StreetEvent | null;
  /** Clock time she first saw a threat, or NaN for none in sight. */
  noticed: number;
  /** Seconds her path clock is late (or, when negative, early) from yielding
   * to people in her lane; eased back to 0 when the way is clear. */
  yieldLag: number;
  /** She is standing aside to let someone by. */
  waiting: boolean;
  /** The client is holding her still (set each frame by Pedestrians.tsx,
   * for instance while she sneezes); her path clock waits too. */
  coldHold: boolean;
  /** Multiplier on her walking speed for the leg animation (0 while held). */
  speedScale: number;
  /** She is backing away along her lane from a sick player (see
   * yieldStreetWalker), so she is drawn facing the other way. */
  backward: boolean;
  /** Meters added to her position to keep a dodge or throw out of walls and
   * people (see constrainStreetWalker). */
  correctionX: number;
  correctionZ: number;
};

/** A walker with nothing happening to her. */
export const newStreet = (): StreetState => ({
  lag: 0,
  ev: null,
  noticed: Number.NaN,
  yieldLag: 0,
  waiting: false,
  coldHold: false,
  speedScale: 1,
  backward: false,
  correctionX: 0,
  correctionZ: 0,
});

/** Where she is and what she is doing: `held` while she stands (fallen,
 * frozen, staring), `reaction` while a clip plays. */
export type StreetPose = PedestrianPose & {
  held: boolean;
  reaction: ReactionId | null;
};

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
/** Smoothstep of 0..1. */
const smooth = (v: number) => v * v * (3 - 2 * v);

/** Her offset off her line at clock time `time` (during or after event `ev`),
 * along one axis (0 = x, 1 = z): the starting offset plus the push as it
 * eases in, all fading to zero over RETURN_SECONDS once the hold ends. */
function offsetAxis(ev: StreetEvent, time: number, axis: 0 | 1): number {
  const since = time - ev.at;
  const k = ev.pushSeconds > 0 ? smooth(clamp01(since / ev.pushSeconds)) : 1;
  const decay = 1 - smooth(clamp01((since - ev.hold) / RETURN_SECONDS));
  return (ev.from[axis] + ev.push[axis] * k) * decay;
}

/** Seconds of her walk the event has taken by `time`. */
const heldFor = (ev: StreetEvent, time: number) =>
  Math.min(ev.hold, Math.max(0, time - ev.at));

/** Her pose at `time` (shared-clock seconds), into `out`: her walk along her
 * own path (delayed by every lag and by the current event's stop), plus the
 * event's offset, with her heading, `held` and any reaction set. */
export function streetPose(
  p: Pedestrian,
  s: StreetState,
  time: number,
  out: StreetPose,
): StreetPose {
  const ev = s.ev;
  pedestrianAt(
    p,
    time - s.lag - s.yieldLag - (ev ? heldFor(ev, time) : 0),
    out,
  );
  out.x += s.correctionX;
  out.z += s.correctionZ;
  out.held = s.waiting || s.coldHold;
  out.reaction = null;
  if (!ev) {
    if (s.backward && !out.activity) out.yaw += Math.PI;
    return out;
  }
  out.x += offsetAxis(ev, time, 0);
  out.z += offsetAxis(ev, time, 1);
  out.held = time - ev.at < ev.hold;
  if (out.held) out.activity = undefined;
  if (out.held && ev.yaw !== null) out.yaw = ev.yaw;
  if (ev.play && time < ev.play.until) out.reaction = reactionAt(ev.play, time);
  return out;
}

// Scratch poses and points reused by the yielding and constraining steps so
// they allocate nothing per frame.
const previous: PedestrianPose = { x: 0, z: 0, yaw: 0 };
const ahead: PedestrianPose = { x: 0, z: 0, yaw: 0 };
const beforePoint: [number, number] = [0, 0];
const afterPoint: [number, number] = [0, 0];

/** Whether the step from beforePoint to afterPoint is clear of other people
 * (`people`, minus her own body `own`) and of moved solids (`dynamics`). */
function streetStepClear(
  people: readonly NpcBody[],
  p: Pedestrian,
  own?: NpcBody,
  dynamics: readonly SolidVolume[] = [],
): boolean {
  // Lanes are reserved clear of static props, so only moved solids (a parked
  // car) block one; a car parked on top of her still lets her walk out.
  const r = p.bike ? 0.5 : 0.35;
  if (
    dynamics.length > 0 &&
    solidOnRoute(afterPoint, r, dynamics) &&
    !solidOnRoute(beforePoint, r, dynamics)
  )
    return false;
  return !blocksNpcStep(
    people,
    beforePoint,
    afterPoint,
    0.14,
    own,
    p.bike ? 0.5 : 0.35,
  );
}

/** Yield to someone in the walking lane without stepping through them.
 * The locally delayed walker eases back onto the shared clock when clear.
 * `dt` is the frame time in seconds; `hurry` above 1 (a sick player nearby)
 * makes her hurry away, even backward along her lane when it is blocked
 * ahead. Updates `s.waiting`, `s.backward`, `s.speedScale` and `s.yieldLag`;
 * does nothing while an event is on her. */
export function yieldStreetWalker(
  p: Pedestrian,
  s: StreetState,
  time: number,
  dt: number,
  people: readonly NpcBody[],
  hurry = 1,
  player: NpcBody | null = people[0] ?? null,
  own?: NpcBody,
  /** Solids that move, like the player's parked car. */
  dynamics: readonly SolidVolume[] = [],
): void {
  s.waiting = false;
  s.backward = false;
  s.speedScale = 1;
  if (dt <= 0 || s.ev) return;
  if (s.coldHold) {
    s.yieldLag += dt;
    s.waiting = true;
    s.speedScale = 0;
    return;
  }
  // her path clock last frame, and where she stood on it
  const before = time - dt - s.lag - s.yieldLag;
  pedestrianAt(p, before, previous);
  beforePoint[0] = previous.x;
  beforePoint[1] = previous.z;
  // fleeing: hurrying, and standing within reach of the player's body
  const obstacle = player?.shape;
  const fleeing =
    hurry > 1 &&
    player &&
    obstacle &&
    player.baseY < 1.84 &&
    player.topY > 0.14 &&
    Math.hypot(previous.x - obstacle.cx, previous.z - obstacle.cz) <
      obstacle.r + 0.35;
  // A sick player increases personal space. Walk away along the reserved
  // corridor, reversing on it if necessary, instead of cutting across props.
  // catching up eases the lag back toward 0 at a quarter of real time
  const catchUp =
    Math.sign(s.yieldLag) * Math.min(Math.abs(s.yieldLag), dt * 0.25);
  const lag = s.yieldLag - (fleeing ? dt * (hurry - 1) : catchUp);
  pedestrianAt(p, time - s.lag - lag, ahead);
  afterPoint[0] = ahead.x;
  afterPoint[1] = ahead.z;
  if (streetStepClear(people, p, own, dynamics)) {
    s.speedScale = 1 + (s.yieldLag - lag) / dt;
    s.yieldLag = lag;
    return;
  }
  if (fleeing) {
    pedestrianAt(p, before - dt * hurry, ahead);
    afterPoint[0] = ahead.x;
    afterPoint[1] = ahead.z;
    if (streetStepClear(people, p, own, dynamics)) {
      s.yieldLag += dt * (1 + hurry);
      s.backward = true;
      s.speedScale = hurry;
      return;
    }
  }
  s.yieldLag += dt;
  s.waiting = true;
  s.speedScale = 0;
}

/** A dodge or throw can leave a reserved lane. Sweep its actual displacement
 * against the street and nearby bodies, then recover smoothly to the lane.
 * Walks her pose from `previousTime` to `time` in steps of at most 0.15 m
 * (and 12 m/s), stopping at the first wall or body, and stores how far short
 * she fell in `s.correctionX/Z`. */
export function constrainStreetWalker(
  p: Pedestrian,
  s: StreetState,
  time: number,
  dt: number,
  people: readonly NpcBody[],
  previousTime = time - dt,
  own?: NpcBody,
  /** Solids that move, like the player's parked car. */
  dynamics: readonly SolidVolume[] = [],
): void {
  const old = streetPose(p, s, previousTime, scratch);
  beforePoint[0] = old.x;
  beforePoint[1] = old.z;
  const from: Vec2 = beforePoint;
  s.correctionX = 0;
  s.correctionZ = 0;
  const aim = streetPose(p, s, time, scratch);
  afterPoint[0] = aim.x;
  afterPoint[1] = aim.z;
  const target: Vec2 = afterPoint;
  const distance = Math.hypot(target[0] - from[0], target[1] - from[1]);
  const steps = Math.max(1, Math.ceil(Math.min(distance, 12 * dt) / 0.15));
  let at = from;
  for (let i = 0; i < steps; i++) {
    const next = stepInArea(
      CITY_AREA,
      at,
      target,
      Math.min(0.15, (12 * dt) / steps),
    );
    if (
      solidOnRoute(next, p.bike ? 0.5 : 0.35, dynamics) ||
      blocksNpcStep(people, at, next, 0.14, own, p.bike ? 0.5 : 0.35)
    )
      break;
    at = next;
  }
  s.correctionX = at[0] - target[0];
  s.correctionZ = at[1] - target[1];
}

/** Drops an event that is fully over, folding its stop into her lag. */
export function settle(s: StreetState, time: number): void {
  const ev = s.ev;
  if (!ev || time < ev.at + ev.hold + RETURN_SECONDS) return;
  s.lag += ev.hold;
  s.ev = null;
}

/** Starts `ev` on her, carrying on from wherever the last one left her: the
 * old event's current offset becomes `ev.from`, and the time it held her so
 * far is folded into her lag. */
function begin(s: StreetState, ev: StreetEvent): void {
  const old = s.ev;
  if (old) {
    ev.from = [offsetAxis(old, ev.at, 0), offsetAxis(old, ev.at, 1)];
    s.lag += heldFor(old, ev.at);
  }
  s.ev = ev;
}

/** Whether she is down (fallen or getting up) at `time`. */
const down = (s: StreetState, time: number) =>
  s.ev?.kind === "knock" && time - s.ev.at < s.ev.hold;

/** Whether she is mid-reaction of any kind at `time` (an event whose hold has
 * not yet ended). */
const busy = (s: StreetState, time: number) =>
  s.ev !== null && time - s.ev.at < s.ev.hold;

/**
 * A car at `speed` m/s, heading (fx, fz), hits her at `time`: by its speed
 * a stumble, a knockdown or a hard fall, thrown along its way, and always a
 * get-up after a fall. A hit while she is already down changes nothing.
 */
export function knock(
  s: StreetState,
  time: number,
  speed: number,
  fx: number,
  fz: number,
): void {
  const outcome = hitOutcome(speed);
  if (!outcome || down(s, time)) return;
  const id = hitReaction(outcome);
  const play = startReaction(null, id, time);
  if (!play) return;
  const far = knockback(speed);
  begin(s, {
    kind: "knock",
    at: time,
    hold: play.until - time,
    push: [fx * far, fz * far],
    pushSeconds: THROW_SECONDS,
    from: [0, 0],
    yaw: null,
    play,
  });
  s.noticed = Number.NaN;
}

/** Seconds walker `i` takes to notice a car bearing down: 0.75 to 1.45,
 * never instantly, and fixed per walker. */
export const noticeDelay = (i: number): number => 0.75 + hash(i, 205) * 0.7;

/** Whether walker `i` freezes rather than dodges: about 22% of walkers. */
export const freezes = (i: number): boolean => hash(i, 206) < 0.22;

/** Whether `car` bears down on someone at `at`: moving faster than
 * THREAT_SPEED, with her within 2 m of its line, ahead of it and less than
 * THREAT_SECONDS (2.5 s) away at its speed. */
export function threatened(car: CarNow, at: { x: number; z: number }): boolean {
  if (!(car.speed >= THREAT_SPEED)) return false;
  const px = at.x - car.x;
  const pz = at.z - car.z;
  const along = px * car.fx + pz * car.fz;
  const across = Math.abs(-px * car.fz + pz * car.fx);
  return (
    along > 0 &&
    across < THREAT_HALF_WIDTH &&
    along / car.speed < THREAT_SECONDS
  );
}

/** Whether someone at `at` is inside the outline of `car` (a box `length` by
 * `width` meters around its center, along and across its heading), allowing
 * for her own radius. */
export function touches(
  car: CarNow,
  length: number,
  width: number,
  at: { x: number; z: number },
): boolean {
  const px = at.x - car.x;
  const pz = at.z - car.z;
  const along = px * car.fx + pz * car.fz;
  const across = Math.abs(-px * car.fz + pz * car.fx);
  return Math.abs(along) <= length / 2 + PERSON && across <= width / 2 + PERSON;
}

/** Scratch pose for queries that only need where she is. */
const scratch: StreetPose = {
  x: 0,
  z: 0,
  yaw: 0,
  held: false,
  reaction: null,
};

/** Flinch at a nearby siren or speeding vehicle (over 15 m/s) within 12 m
 * without interrupting a fall: she stops, faces it and steps up to 1 m
 * across her strip, away from the car and clear of walls. Not again within
 * 1.5 s of noticing a car. */
export function evadeFastCar(
  s: StreetState,
  p: Pedestrian,
  time: number,
  car: { x: number; z: number; speed: number; siren: boolean },
): void {
  if (
    busy(s, time) ||
    time - s.noticed < 1.5 ||
    (!car.siren && car.speed <= 15)
  )
    return;
  const at = streetPose(p, s, time, scratch);
  const dx = at.x - car.x;
  const dz = at.z - car.z;
  const distance = Math.hypot(dx, dz);
  if (distance > 12) return;
  // Step across the strip, away from the car, without leaving its surface.
  const alongX = Math.abs(p.b[0] - p.a[0]) >= Math.abs(p.b[1] - p.a[1]);
  const coordinate = alongX ? at.z : at.x;
  const away = alongX ? dz : dx;
  const low = alongX ? p.bounds[2] : p.bounds[0];
  const high = alongX ? p.bounds[3] : p.bounds[1];
  const sign =
    away === 0
      ? high - coordinate >= coordinate - low
        ? 1
        : -1
      : Math.sign(away);
  let step =
    sign *
    Math.min(1, Math.max(0, sign > 0 ? high - coordinate : coordinate - low));
  if (isBlocked(CITY_AREA, alongX ? [at.x, at.z + step] : [at.x + step, at.z]))
    step = 0;
  begin(s, {
    kind: "freeze",
    at: time,
    hold: FREEZE_HOLD,
    push: alongX ? [0, step] : [step, 0],
    pushSeconds: DODGE_SECONDS,
    from: [0, 0],
    yaw: yawTowards([at.x, at.z], [car.x, car.z]),
    play: startReaction(null, "hit-front", time),
  });
}

/**
 * Walker `i` with `car` near her at `time`: while it bears down she notices
 * it after her own delay, then dodges sideways out of its line or freezes
 * and faces it, flinching. Call it every step the car is about.
 */
export function startle(
  s: StreetState,
  p: Pedestrian,
  i: number,
  time: number,
  car: CarNow,
): void {
  // mid-reaction she is not watching the road: a later car is noticed afresh
  if (busy(s, time)) {
    s.noticed = Number.NaN;
    return;
  }
  const at = streetPose(p, s, time, scratch);
  if (!threatened(car, at)) {
    s.noticed = Number.NaN;
    return;
  }
  if (Number.isNaN(s.noticed)) s.noticed = time;
  if (time - s.noticed < noticeDelay(i)) return;
  s.noticed = Number.NaN;
  const me: Vec2 = [at.x, at.z];
  const from: Vec2 = [car.x, car.z];
  if (freezes(i)) {
    begin(s, {
      kind: "freeze",
      at: time,
      hold: FREEZE_HOLD,
      push: [0, 0],
      pushSeconds: 0,
      from: [0, 0],
      yaw: yawTowards(me, from),
      play: startReaction(null, "hit-front", time),
    });
    return;
  }
  // sideways, away from the car's line (dead center: her own way)
  const side = -(at.x - car.x) * car.fz + (at.z - car.z) * car.fx;
  const sign = side > 0 || (side === 0 && hash(i, 207) < 0.5) ? 1 : -1;
  begin(s, {
    kind: "dodge",
    at: time,
    hold: DODGE_HOLD,
    push: [-car.fz * DODGE * sign, car.fx * DODGE * sign],
    pushSeconds: DODGE_SECONDS,
    from: [0, 0],
    yaw: null,
    play: startReaction(null, hitDirection(at.yaw, me, from), time),
  });
}

/** A bystander stops for WATCH_HOLD seconds and turns to look at `spot` (a
 * hit nearby). Never interrupts someone mid-reaction. */
export function watch(
  s: StreetState,
  p: Pedestrian,
  time: number,
  spot: Vec2,
): void {
  if (busy(s, time)) return;
  const at = streetPose(p, s, time, scratch);
  begin(s, {
    kind: "watch",
    at: time,
    hold: WATCH_HOLD,
    push: [0, 0],
    pushSeconds: 0,
    from: [0, 0],
    yaw: yawTowards([at.x, at.z], spot),
    play: null,
  });
}

/** Freeze an NPC at her current spot or guide a witness to a clear place by
 * the bout. The event keeps her ordinary sidewalk clock paused throughout
 * (hold is Infinity until releaseFightWatcher). `spot` is where she should
 * stand (her current spot if it is blocked), `watchAt` what she faces and
 * `displayed` where she is drawn now, if not on her path. Returns false when
 * she is already mid-reaction. */
export function holdForFight(
  s: StreetState,
  p: Pedestrian,
  time: number,
  spot: Vec2,
  watchAt: Vec2,
  displayed?: Vec2,
): boolean {
  if (busy(s, time)) return false;
  const at = streetPose(p, s, time, scratch);
  const start: Vec2 = displayed ?? [at.x, at.z];
  const target = isBlocked(CITY_AREA, spot) ? start : spot;
  const event: StreetEvent = {
    kind: "watch",
    at: time,
    hold: Infinity,
    push: [target[0] - start[0], target[1] - start[1]],
    pushSeconds: 0.6,
    from: [0, 0],
    yaw: yawTowards(start, watchAt),
    play: null,
  };
  begin(s, event);
  event.from = [
    event.from[0] + start[0] - at.x,
    event.from[1] + start[1] - at.z,
  ];
  return true;
}

/** Ends an open-ended fight hold at `time`: she stands for the time she has
 * already held, then drifts back onto her line. */
export function releaseFightWatcher(s: StreetState, time: number): void {
  if (s.ev?.kind === "watch" && s.ev.hold === Infinity)
    s.ev.hold = Math.max(0, time - s.ev.at);
}

/** Whether she is still held for a fight: a watcher whose hold is open-ended
 * (until released) and not yet over. A car hit or an explicit release can
 * interrupt an encounter. */
export function heldForFight(s: StreetState, time: number): boolean {
  return s.ev?.kind === "watch" && s.ev.hold === Infinity && busy(s, time);
}

/** A peer's fight can animate a pedestrian, never another player: plays
 * `reaction` on her at `time`, facing `from`. Returns whether it started
 * (not when she is down, held for a fight, or already in a later event). */
export function replayFightReaction(
  s: StreetState,
  p: Pedestrian,
  time: number,
  from: Vec2,
  reaction: ReactionId,
): boolean {
  if ((s.ev && s.ev.at > time) || down(s, time) || heldForFight(s, time))
    return false;
  const at = streetPose(p, s, time, scratch);
  const play = startReaction(null, reaction, time);
  if (!play) return false;
  begin(s, {
    kind: reaction === "trip-fall" ? "knock" : "watch",
    at: time,
    hold: play.until - time,
    push: [0, 0],
    pushSeconds: 0,
    from: [0, 0],
    yaw: yawTowards([at.x, at.z], from),
    play,
  });
  return true;
}
