// Activity-to-ladder rewards and atomic save updates (minigames, shifts, room
// visits, club nights, city events, lifting). Discoveries and event
// occurrences share their saved claim with the XP, so reloads cannot repay it.
// Pure functions from one SaveV1 to the next; the client commits the result.
import { mayEnter } from "../core/age.ts";
import { dayOf } from "../economy/challenges.ts";
import {
  careerOf,
  careerRank,
  promotionFor,
  raised,
} from "../economy/careers.ts";
import {
  CITY_EVENT_LADDER,
  CITY_EVENT_XP,
} from "../city/events/cityEventKinds.ts";
import { cityHourOf } from "../city/weather/cityClock.ts";
import type { CityEvent } from "../city/events/cityEvents.ts";
import { visit } from "../economy/collections.ts";
import { tagStolen } from "../crime/lift.ts";
import { schedule } from "../events/events.ts";
import type { MinigameId } from "../hotspots.ts";
import type { PrizeGame } from "../economy/prizes.ts";
import type { RoomId } from "../rooms.ts";
import type { SaveV1 } from "../save.ts";
import { settleShift, type Job, type ShiftResult } from "../economy/shifts.ts";
import { earn, payoutFor, type PayGrade } from "../economy/wallet.ts";
export { payHobbyMilestones } from "./hobbyRewards.ts";

import {
  applyPrize,
  GAME_LADDERS,
  GRADE_XP,
  rewardXp,
  scorePrize,
} from "./prizeRewards.ts";
export {
  applyPrize,
  CHALLENGE_XP,
  GAME_LADDERS,
  prizeXp,
  rewardXp,
  scorePrize,
  type ScoredPrize,
} from "./prizeRewards.ts";

/** Fame XP for being at a club on one of its nights; the server pays it too. */
export const EVENT_NIGHT_XP = 75;

/** Pays a legacy (pre-prize-card) minigame result: the grade's coins plus its
 * grade XP, on Hustle for the bar game and Fame otherwise. */
export function rewardLegacy(
  s: SaveV1,
  game: MinigameId,
  grade: PayGrade,
): SaveV1 {
  return rewardXp(
    { ...s, coins: earn(s.coins, payoutFor(grade)) },
    game === "last-call" ? "hustle" : "fame",
    GRADE_XP[grade],
  );
}

/** Grades and commits a finished prize game in one step. Null when the score
 * is impossible (see scorePrize); otherwise the card data plus the new save. */
export function finishPrize(
  s: SaveV1,
  game: PrizeGame,
  score: number,
  now: number,
) {
  const r = scorePrize(s, game, score, now);
  return r && { ...r, save: applyPrize(s, game, r) };
}

/** A finished paid shift (shifts.ts): its wage and job-ladder XP land in the save
 * together with the shift count, so a reload cannot replay it. The wage gets
 * the career rank's raise (careers.ts); the shift that earns a promotion also
 * pays its bonus, both in the returned `coins`. */
export function finishShift(
  s: SaveV1,
  job: Job,
  result: ShiftResult,
  now: number,
) {
  const w = settleShift(s.shifts, job, result, dayOf(now));
  if (w.shifts === s.shifts)
    return { ...w, night: false, promotion: null, save: s };
  const date = new Date(now);
  // A bad clock reads as noon, so it never earns the night premium.
  const hour = Number.isFinite(date.getTime()) ? cityHourOf(date) : 12;
  // Night shifts (22:00-06:00 city time) pay 25% more, before the rank raise.
  const night = hour >= 22 || hour < 6;
  const nightWage = night ? Math.floor(w.coins * 1.25) : w.coins;
  const wage = raised(nightWage, careerRank(s.shifts.worked, careerOf(job)));
  const promotion = promotionFor(s.shifts.worked, w.shifts.worked, job);
  const coins = wage + (promotion?.bonus ?? 0);
  const paid = { ...s, coins: earn(s.coins, coins), shifts: w.shifts };
  return {
    ...w,
    coins,
    night: nightWage > w.coins,
    promotion,
    save: rewardXp(paid, GAME_LADDERS[job], w.xp),
  };
}

/** XP for walking into a room: 30 Street XP the first time it joins the album,
 * plus Fame XP once per club night running in it. The night's claim stores the
 * end time of the night, so a reload mid-night cannot repay it. Rooms the
 * player may not enter (age gate) pay nothing. */
export function rewardVisit(
  s: SaveV1,
  room: RoomId,
  now: number,
  adultOk: boolean,
): SaveV1 {
  if (!mayEnter(room, adultOk)) return s;
  let next = s;
  // visit() skips rooms outside the album (jail): pay only when it records one
  const visited = visit(s.visited, room);
  if (visited.length > s.visited.length)
    next = rewardXp({ ...s, visited }, "street", 30);
  if (!Number.isSafeInteger(now) || now < 0) return next;
  for (const night of schedule(now)) {
    if (!night.on || !night.clubs.includes(room)) continue;
    const end = now + night.leftMs;
    if ((next.progression.events[night.id] ?? 0) >= end) continue;
    next = rewardXp(
      {
        ...next,
        progression: {
          ...next.progression,
          events: { ...next.progression.events, [night.id]: end },
        },
      },
      "fame",
      EVENT_NIGHT_XP,
    );
  }
  return next;
}

/** Joining a live city event (cityEvents.ts): its ladder's XP (Street for crime, Fame for crowds) once per
 * occurrence. The claim lands in the save with the XP, so a reload cannot repay it. */
export function rewardCityEvent(s: SaveV1, event: CityEvent): SaveV1 {
  if ((s.progression.city[event.kind] ?? -1) >= event.slot) return s;
  return rewardXp(
    {
      ...s,
      progression: {
        ...s.progression,
        city: { ...s.progression.city, [event.kind]: event.slot },
      },
    },
    CITY_EVENT_LADDER[event.kind],
    CITY_EVENT_XP[event.kind],
  );
}

/** Street XP for lifting an item you didn't own. */
export const LIFT_XP = 75;

/** A lift that got out the door: the item is yours and tagged stolen. Street
 * XP only for an item you didn't own, so re-lifting it pays nothing. */
export function rewardSteal(s: SaveV1, id: string, storeId: string): SaveV1 {
  const owned = s.wardrobe.includes(id);
  const next = {
    ...s,
    wardrobe: owned ? s.wardrobe : [...s.wardrobe, id],
    crime: tagStolen(s.crime, id, storeId),
  };
  return owned ? next : rewardXp(next, "street", LIFT_XP);
}
