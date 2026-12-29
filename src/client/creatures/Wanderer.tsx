// A creature that wanders the loop round its pen (zoo.ts loopAt): it idles,
// walks a stretch, grazes, and stops to look at a visitor who comes close
// (creature.ts decides the moods). `player` is optional; without one the
// animal never turns alert. Used by the zoo, farm and forest rooms and the park wildlife.

import { useMemo, type JSX } from "react";
import {
  ALERT_RANGE,
  newWanderer,
  stepWanderer,
  turnToward,
} from "../../game/venues/outdoors/creature.ts";
import {
  MOOD_CLIP,
  type LandKind,
} from "../../game/venues/outdoors/creatures.ts";
import { loopAt, type Rect } from "../../game/venues/outdoors/zoo.ts";
import type { Vec2 } from "../../game/core/walk.ts";
import type { Player } from "../world/PlayerController.tsx";
import { Creature, type CreaturePose } from "./Creature.tsx";

/** How fast (rad/s) an animal turns to face its way or a visitor. */
const TURN = 2.5;

/** One wandering animal on the elliptical loop `loopAt` draws inside `pen`
 * (inset 1.6 m from the fence), starting at angle `phase`. The animal's
 * whole state (mood, timer, angle) is `w`, stepped by `stepWanderer`. */
export function WanderingCreature({
  kind,
  pen,
  speed,
  phase,
  dir = 1,
  y = 0,
  player,
  track,
}: {
  kind: LandKind;
  /** The habitat's fence rectangle, in room coordinates. */
  pen: Rect;
  /** Meters per second while walking. */
  speed: number;
  /** Starting angle round the loop. */
  phase: number;
  /** 1 walks the loop one way, -1 the other. */
  dir?: 1 | -1;
  /** Height of the ground the animal stands on. */
  y?: number;
  /** The visitor; within `ALERT_RANGE` the animal stops and faces her. */
  player?: Player;
  /** Kept up to date with where the animal stands (for the photo hunt). */
  track?: { at: Vec2 };
}): JSX.Element {
  // the animal's mood state; the starting timer (1 to 3 s) staggers each animal
  const w = useMemo(() => newWanderer(phase, 1 + (phase % 3)), [phase]);
  // the yaw it shows now, eased toward its heading in `drive`
  const yaw = useMemo(
    () => ({ v: loopAt(pen, 0, 1, phase).yaw }),
    [pen, phase],
  );
  // loop radius in meters (the longer half-axis, as `loopAt` uses), to turn speed into rad/s
  const radius = Math.max(pen.x1 - pen.x0, pen.z1 - pen.z0) / 2 - 1.6;
  // runs every frame inside `Creature`: places the animal, then steps its mood
  const drive = (dt: number, pose: CreaturePose) => {
    const here = loopAt(pen, 0, 1, w.a);
    pose.x = here.at[0];
    pose.z = here.at[1];
    pose.y = y;
    if (track) track.at = here.at;
    const near =
      player !== undefined &&
      Math.hypot(player.pos.x - pose.x, player.pos.z - pose.z) < ALERT_RANGE;
    stepWanderer(w, dt, near, (dir * speed) / radius, Math.random);
    // face along the loop (reversed when walking it the other way), or at the visitor when alert
    const heading =
      near && player
        ? Math.atan2(player.pos.x - pose.x, player.pos.z - pose.z)
        : here.yaw + (dir < 0 ? Math.PI : 0);
    yaw.v = turnToward(yaw.v, heading, TURN * dt);
    pose.yaw = yaw.v;
    pose.clip = MOOD_CLIP[w.mood];
  };
  return <Creature kind={kind} drive={drive} />;
}
