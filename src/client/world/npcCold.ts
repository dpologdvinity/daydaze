// One NPC's cold step, shared by ColdNpc (a single doll) and ColdCrowd
// (instanced figures and queues): a healthy NPC can catch a cold from a
// lingering germ cloud, and a sick one sneezes or coughs on a nearby player,
// with masks, elbow covers and the dev panel's forced sneeze. Plain functions
// over the cold desk, so they are unit-tested without React.
import { playCough, playSneeze } from "../../audio/coldSounds.ts";
import {
  catchFromClouds,
  coldRoll,
  npcColdSeverity,
  npcCoughsInstead,
  npcCoversSneeze,
  npcHasCold,
  npcReachDist,
  npcSneezeCooldown,
  npcSneezeDue,
  npcWearsMask,
} from "../../game/health/cold.ts";
import { coldDesk, healedNpcs, infectedNpcs, isNpcInfected } from "./cold.ts";
import { playerSpot } from "./playerSpot.ts";

/** How often a mounted NPC re-checks her cold, in seconds of the frame clock. */
const CHECK_EVERY = 0.5;

/**
 * A sick NPC sneezes or coughs where she stands: the sound within earshot, then
 * the droplets handed to the player's infection check. A dev-forced sneeze is
 * always an uncovered sneeze; otherwise she sometimes coughs or covers it.
 */
export function npcSneezeOrCough(
  id: string,
  x: number,
  y: number,
  z: number,
  yaw: number,
  /** Distance to the player in meters (sound within 10 m). */
  dist: number,
  forced: boolean,
  female: boolean,
  indoor: boolean,
): void {
  if (forced) coldDesk.forcedSickNpcId = null;
  const hourBucket = Math.floor(Date.now() / 3_600_000);
  const severity = npcColdSeverity(id, hourBucket);
  const cough = !forced && npcCoughsInstead(severity, coldRoll());
  if (dist <= 10) {
    if (cough) playCough(severity !== "mild", dist, female);
    else playSneeze(dist, female);
  }
  const covered = !forced && npcCoversSneeze(coldRoll());
  coldDesk.onExpose?.({
    fromPos: [x, z],
    fromY: y,
    fromYaw: yaw,
    sneezerMasked: npcWearsMask(id, hourBucket),
    coverKind: covered ? "elbow" : "none",
    severity,
    kind: cough ? "cough" : "sneeze",
    indoor,
  });
}

/** One NPC's cold cadence: when she may sneeze next and when to look again. */
export type NpcColdTimer = {
  /** Frame-clock time (s) before which she will not sneeze again. */
  readyAt: number;
  /** Frame-clock time (s) of her next cold check. */
  nextCheck: number;
  /** The last `forceNearestNpcSickAt` she has noticed. */
  heardForce: number;
  /** Whether she was sick at her last check (read between checks). */
  sick: boolean;
};

/** A fresh timer: ready now, checking at once, already up to date on forced sneezes. */
export function newNpcColdTimer(): NpcColdTimer {
  return {
    readyAt: 0,
    nextCheck: 0,
    heardForce: coldDesk.forceNearestNpcSickAt,
    sick: false,
  };
}

/**
 * One NPC's cold step at her live world position: a dev-forced sneeze comes
 * half a second after "infect nearest" picks her; every half second a healthy
 * NPC may catch a cold from a lingering germ cloud, and a sick one sneezes or
 * coughs when due. Between checks (and for a healthy NPC) it allocates
 * nothing; a sneeze or cough builds one event for App. `seed` spreads her
 * cooldowns, `t` is the frame clock in seconds. Returns whether she is sick.
 */
export function stepNpcCold(
  id: string,
  x: number,
  y: number,
  z: number,
  yaw: number,
  female: boolean,
  seed: number,
  indoor: boolean,
  t: number,
  timer: NpcColdTimer,
): boolean {
  if (coldDesk.forceNearestNpcSickAt !== timer.heardForce) {
    timer.heardForce = coldDesk.forceNearestNpcSickAt;
    if (coldDesk.forcedSickNpcId === id) {
      timer.readyAt = t + 0.5;
      timer.nextCheck = Math.min(timer.nextCheck, t + 0.5);
    }
  }
  if (t < timer.nextCheck) return timer.sick;
  timer.nextCheck = t + CHECK_EVERY;
  const nowMs = Date.now();
  const hourBucket = Math.floor(nowMs / 3_600_000);
  const sick =
    !healedNpcs.has(id) &&
    (isNpcInfected(id, nowMs) || npcHasCold(id, hourBucket));
  timer.sick = sick;
  if (!sick) {
    if (
      coldDesk.germClouds.length > 0 &&
      catchFromClouds(
        coldDesk.germClouds,
        x,
        y,
        z,
        nowMs,
        npcWearsMask(id, hourBucket),
        id,
        coldRoll,
      )
    ) {
      healedNpcs.delete(id);
      infectedNpcs.set(id, nowMs);
    }
    return false;
  }
  const forced = coldDesk.forcedSickNpcId === id;
  const dist = npcReachDist(
    x - playerSpot.x,
    y - playerSpot.y,
    z - playerSpot.z,
  );
  if (!npcSneezeDue(forced, sick, dist, t, timer.readyAt)) return true;
  timer.readyAt = t + npcSneezeCooldown(seed);
  npcSneezeOrCough(id, x, y, z, yaw, dist, forced, female, indoor);
  return true;
}
