// City events that come to you: a heist going off at City Trust, a police
// chase tearing through downtown, a flash mob or a celebrity sighting in
// Downtown Plaza, a storm or a blackout over the whole city. This names the
// one that is live on the shared event clock, where it is, and who is close
// enough to join (joining pays XP once per occurrence, see
// progression/activities.ts). The heist and chase themselves are scheduled
// and animated by heist.ts and chase.ts, the others by their own files in
// this folder and weather/storm.ts, so every player sees, and is offered,
// the same one. Pure.

import type { Vec2 } from "../../core/walk.ts";
import {
  isPopupKind,
  POPUP_LENGTH,
  POPUP_SLOT,
  popupKind,
  popupSite,
  popupStart,
} from "./popups.ts";
import type { CityEventKind } from "./cityEventKinds.ts";
import {
  blankChase,
  CHASE_LENGTH,
  CHASE_SLOT,
  chaseFrame,
  chaseInto,
} from "../traffic/chase.ts";
import {
  CELEBRITY_LENGTH,
  CELEBRITY_SLOT,
  celebrityInto,
  celebrityWhere,
} from "./celebrity.ts";
import {
  FLASHMOB_LENGTH,
  FLASHMOB_SLOT,
  flashMobInto,
  flashMobSpot,
} from "./flashMob.ts";
import {
  STORM_LENGTH,
  STORM_SHELTER,
  STORM_SLOT,
  stormInto,
} from "../weather/storm.ts";
import {
  BLACKOUT_LENGTH,
  BLACKOUT_SLOT,
  SUBSTATION,
  blackoutInto,
} from "./blackout.ts";
import { BANK_DOOR, HEIST_LENGTH, HEIST_SLOT, heistInto } from "./heist.ts";

/** How close, in meters, you must be to the action to join it. */
export const JOIN_RADIUS = 30;

/** The popup copy for one event kind. */
export type CityEventDef = {
  title: string;
  /** The popup's line while it is on. */
  blurb: string;
  /** The Join button's label when it is not just "Join". */
  join?: string;
};

/** Popup copy for every kind (XP and ladder live in cityEventKinds.ts). */
export const CITY_EVENTS: Record<CityEventKind, CityEventDef> = {
  heist: {
    title: "Heist at City Trust",
    blurb:
      "The alarm is going off on Main Avenue. Get there before the getaway.",
  },
  chase: {
    title: "Police chase",
    blurb: "Squad cars are tearing through downtown after a sports car.",
  },
  flashmob: {
    title: "Flash mob",
    blurb: "Strangers in Downtown Plaza just broke into the same dance.",
  },
  celebrity: {
    title: "Celebrity sighting",
    blurb: "Word is a star is strolling through Downtown Plaza. Find her.",
  },
  storm: {
    title: "Thunderstorm",
    blurb: "Thunder over the whole city. Duck under cover in Downtown Plaza.",
    join: "Ride it out",
  },
  "street-performer": {
    title: "Sidewalk Spotlight",
    blurb: "A street performer has set up a short show.",
    join: "Applaud",
  },
  "traveling-merchant": {
    title: "Wandering Wardrobe",
    blurb: "A traveling vintage vendor has a rotating bargain.",
    join: "Meet merchant",
  },
  "popup-party": {
    title: "Plaza Afterglow",
    blurb: "An impromptu dance gathering is on the plaza.",
    join: "Dance together",
  },
  blackout: {
    title: "Blackout",
    blurb: "The grid is down. The crew at the plaza substation needs a hand.",
    join: "Help out",
  },
};

/** One live event: `slot` is its occurrence number on its kind's own clock
 * (the claim a save records so each occurrence pays once), `where` is the
 * action right now as [x, z] meters and `left` the seconds until it is over. */
export type CityEvent = {
  kind: CityEventKind;
  slot: number;
  where: Vec2;
  left: number;
};

/** Reused by chaseFrame so polling the chase allocates nothing. */
const scratchChase = blankChase();

/** The event of `kind` under way at clock time `t` (shared clock seconds), or
 * null. Each kind has its own slot length, so `slot` numbers differ per kind.
 * The final branch is the chase: it follows the fleeing car, so `where` moves. */
export function cityEventAt(kind: CityEventKind, t: number): CityEvent | null {
  if (isPopupKind(kind)) {
    const slot = Math.floor(t / POPUP_SLOT);
    const into = t - popupStart(slot);
    if (popupKind(slot) !== kind || into < 0 || into >= POPUP_LENGTH)
      return null;
    return {
      kind,
      slot,
      where: popupSite(slot).where,
      left: POPUP_LENGTH - into,
    };
  }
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
  if (kind === "flashmob") {
    const into = flashMobInto(t);
    if (into === null) return null;
    const slot = Math.floor(t / FLASHMOB_SLOT);
    return {
      kind,
      slot,
      where: flashMobSpot(slot),
      left: FLASHMOB_LENGTH - into,
    };
  }
  if (kind === "celebrity") {
    const into = celebrityInto(t);
    if (into === null) return null;
    const slot = Math.floor(t / CELEBRITY_SLOT);
    return {
      kind,
      slot,
      where: celebrityWhere(slot, into),
      left: CELEBRITY_LENGTH - into,
    };
  }
  if (kind === "storm") {
    const into = stormInto(t);
    if (into === null) return null;
    return {
      kind,
      slot: Math.floor(t / STORM_SLOT),
      where: STORM_SHELTER,
      left: STORM_LENGTH - into,
    };
  }
  if (kind === "blackout") {
    const into = blackoutInto(t);
    if (into === null) return null;
    return {
      kind,
      slot: Math.floor(t / BLACKOUT_SLOT),
      where: SUBSTATION,
      left: BLACKOUT_LENGTH - into,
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

/** Which of several live events to offer: the nearest one `at` can join, else
 * the nearest of all, so a far-off heist never hides a flash mob you are
 * standing in. Null for none. */
export function pickOffer(
  events: readonly CityEvent[],
  at: Vec2,
): CityEvent | null {
  let best: CityEvent | null = null;
  for (const event of events) {
    if (best === null) {
      best = event;
      continue;
    }
    const nearer = distanceTo(event, at) < distanceTo(best, at);
    const joinable = canJoin(event, at);
    const bestJoinable = canJoin(best, at);
    if (joinable !== bestJoinable ? joinable : nearer) best = event;
  }
  return best;
}

/** Meters from `at` to the event's action. */
export function distanceTo(event: CityEvent, at: Vec2): number {
  return Math.hypot(at[0] - event.where[0], at[1] - event.where[1]);
}

/** Whether `at` is within JOIN_RADIUS of the event's action. */
export function canJoin(event: CityEvent, at: Vec2): boolean {
  return distanceTo(event, at) <= JOIN_RADIUS;
}

/** Whether a Join click still counts: the same occurrence (`event.slot`) is
 * live at clock time `t` and `at` is still within the join radius. The popup
 * polls twice a second, so the offer it showed may have gone stale. */
export function stillJoinable(event: CityEvent, at: Vec2, t: number): boolean {
  const live = cityEventAt(event.kind, t);
  return live !== null && live.slot === event.slot && canJoin(live, at);
}
