// City events that come to you: a heist going off at City Trust, a police
// chase tearing through downtown. This names the one that is live on the
// shared event clock, where it is, and who is close enough to join (joining
// pays XP once per occurrence, see progression/activities.ts). The heist and
// chase themselves are scheduled and animated by heist.ts and chase.ts, so
// every player sees, and is offered, the same one. Pure.

import type { Vec2 } from "../walk.ts";
import {
  blankChase,
  CHASE_LENGTH,
  CHASE_SLOT,
  chaseFrame,
  chaseInto,
} from "./chase.ts";
import { BANK_DOOR, HEIST_LENGTH, HEIST_SLOT, heistInto } from "./heist.ts";

/** The kinds of event that can be joined. Add a kind here, in `CITY_EVENTS`
 * and in `cityEventAt`; a save's claims are keyed by it (progression.ts). */
export const CITY_EVENT_KINDS = ["heist", "chase"] as const;
export type CityEventKind = (typeof CITY_EVENT_KINDS)[number];

/** How close, in meters, you must be to the action to join it. */
export const JOIN_RADIUS = 30;

export type CityEventDef = {
  title: string;
  /** The popup's line while it is on. */
  blurb: string;
  /** Street XP for joining. */
  xp: number;
};

export const CITY_EVENTS: Record<CityEventKind, CityEventDef> = {
  heist: {
    title: "Heist at City Trust",
    blurb:
      "The alarm is going off on Main Avenue. Get there before the getaway.",
    xp: 60,
  },
  chase: {
    title: "Police chase",
    blurb: "Squad cars are tearing through downtown after a sports car.",
    xp: 60,
  },
};

/** One live event: `slot` is its occurrence number (the claim), `where` is
 * the action right now and `left` the seconds until it is over. */
export type CityEvent = {
  kind: CityEventKind;
  slot: number;
  where: Vec2;
  left: number;
};

const scratchChase = blankChase();

/** The event of `kind` under way at clock time `t` (that kind's own clock),
 * or null. */
export function cityEventAt(kind: CityEventKind, t: number): CityEvent | null {
  if (kind === "heist") {
    const into = heistInto(t);
    return into === null
      ? null
      : {
          kind,
          slot: Math.floor(t / HEIST_SLOT),
          where: BANK_DOOR,
          left: HEIST_LENGTH - into,
        };
  }
  const into = chaseInto(t);
  if (into === null || !chaseFrame(t, scratchChase)) return null;
  const { x, z } = scratchChase.fleeing;
  return {
    kind,
    slot: Math.floor(t / CHASE_SLOT),
    where: [x, z],
    left: CHASE_LENGTH - into,
  };
}

/** Meters from `at` to the event's action. */
export function distanceTo(event: CityEvent, at: Vec2): number {
  return Math.hypot(at[0] - event.where[0], at[1] - event.where[1]);
}

export function canJoin(event: CityEvent, at: Vec2): boolean {
  return distanceTo(event, at) <= JOIN_RADIUS;
}
