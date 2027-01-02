// The kinds of city event that can be joined, kept apart from the scheduler
// (cityEvents.ts, which pulls in the heist and chase) so the save's claim
// cleaning in progression.ts stays light. Add a kind here, in `CITY_EVENTS`
// and in `cityEventAt`; a save's claims are keyed by it.

import { POPUP_KINDS } from "./popups.ts";

/** Joinable event kinds; a save's claims are keyed by these strings. */
export const CITY_EVENT_KINDS = [
  "heist",
  "chase",
  "flashmob",
  "celebrity",
  "storm",
  "blackout",
  ...POPUP_KINDS,
] as const;
export type CityEventKind = (typeof CITY_EVENT_KINDS)[number];

/** Progress claims include car meets, whose forecourts use a separate schedule. */
export const CITY_ATTENDANCE_KINDS = [...CITY_EVENT_KINDS, "car-meet"] as const;
export type CityAttendanceKind = (typeof CITY_ATTENDANCE_KINDS)[number];
/** XP for a car meet (the forecourts run their own schedule). */
export const CAR_MEET_XP = 20;

/** XP for joining each kind (here, not with the titles, so the save's
 * reward code stays out of the scheduler's imports). */
export const CITY_EVENT_XP: Record<CityEventKind, number> = {
  heist: 60,
  chase: 60,
  flashmob: 50,
  celebrity: 50,
  storm: 40,
  blackout: 60,
  "street-performer": 25,
  "traveling-merchant": 20,
  "popup-party": 35,
};

/** The ladder each kind pays into (a literal union, not progression.ts's
 * Ladder, which would make an import cycle): crime, chaos, storms and
 * blackouts pay Street, a crowd you join for the fun of it pays Fame. */
export const CITY_EVENT_LADDER: Record<
  CityEventKind,
  "street" | "fame" | "hustle"
> = {
  heist: "street",
  chase: "street",
  flashmob: "fame",
  celebrity: "fame",
  storm: "street",
  blackout: "street",
  "street-performer": "fame",
  "traveling-merchant": "hustle",
  "popup-party": "fame",
};
