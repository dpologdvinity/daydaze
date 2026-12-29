// Shared, rotating car meets at existing drivable fuel forecourts.
// Time-slotted from the wall clock so every player sees the same meet; also
// owns the attendance journal saved with the player (see save merge rules).
import { GAS_STATIONS, outX, type GasStation } from "./gasStations.ts";
import type { ParkedCar } from "./drive.ts";
import type { Vec2 } from "../../core/walk.ts";
import { addXp, type Progression } from "../../progression/progression.ts";
import { earn } from "../../economy/wallet.ts";
import { CAR_MEET_XP } from "../events/cityEventKinds.ts";
import { isRecord } from "../../core/typed.ts";
/** Length of one meet slot (15 minutes); the meet moves to the next station. */
export const MEET_SLOT_MS = 15 * 60 * 1000;
/** Themes cycle with the station index. */
const THEMES = ["Color cruise", "Retro rides", "Custom night"] as const;
/** The meet running in a slot: where (`at` is [x, z] meters, mid-forecourt:
 * 10 m out from the curb, halfway along the lot), which theme and when it ends
 * (epoch ms). `slot` counts 15-minute slots since the epoch. */
export type CarMeet = {
  slot: number;
  station: GasStation;
  theme: (typeof THEMES)[number];
  at: Vec2;
  ends: number;
};
/** Saved attendance: last attended slot and the lifetime count (>= 1). */
export type CarMeetJournal = { slot: number; attended: number };
/** A meet for the schedule UI, with start time (epoch ms) and whether the
 * journal says the player attended it (or a later slot). */
export type UpcomingMeet = CarMeet & {
  starts: number;
  stationId: string;
  stationName: string;
  attended: boolean;
};

/** The meet for the slot containing `now` (ms since epoch): stations take
 * turns, one per slot, in GAS_STATIONS order. */
export function meetAt(now: number): CarMeet {
  const slot = Math.max(0, Math.floor(now / MEET_SLOT_MS));
  const index = slot % GAS_STATIONS.length;
  const station = GAS_STATIONS[index] ?? GAS_STATIONS[0];
  return {
    slot,
    station,
    theme: THEMES[index] ?? THEMES[0],
    at: [outX(station, 10), (station.z0 + station.z1) / 2],
    ends: (slot + 1) * MEET_SLOT_MS,
  };
}

/** Upcoming rotating car meets starting with the slot active at `now`. */
export function upcomingMeets(
  now: number,
  count: number,
  journal?: CarMeetJournal,
): UpcomingMeet[] {
  const limit = Number.isFinite(count) ? Math.floor(count) : 0;
  if (limit <= 0) return [];
  const startSlot = meetAt(now).slot;
  const lastAttendedSlot = journal?.slot ?? -1;
  const meets: UpcomingMeet[] = [];
  for (let i = 0; i < limit; i++) {
    const starts = (startSlot + i) * MEET_SLOT_MS;
    const meet = meetAt(starts);
    meets.push({
      ...meet,
      starts,
      stationId: meet.station.id,
      stationName: meet.station.name,
      attended: lastAttendedSlot >= meet.slot,
    });
  }
  return meets;
}

/** Validates a journal read from storage or the network; undefined if bad:
 * non-integers, a negative slot, or an attendance count that is below 1 or
 * more than the slots elapsed (slot + 1), since one meet counts once. */
export function cleanCarMeetJournal(
  value: unknown,
): CarMeetJournal | undefined {
  if (
    !isRecord(value) ||
    typeof value.slot !== "number" ||
    !Number.isSafeInteger(value.slot) ||
    value.slot < 0 ||
    typeof value.attended !== "number" ||
    !Number.isSafeInteger(value.attended) ||
    value.attended < 1 ||
    value.attended > value.slot + 1
  )
    return undefined;
  return { slot: value.slot, attended: value.attended };
}

/** On foot, with your car within 5 m of the meet and you within 5 m of your car. */
export function canAttendMeet(
  meet: CarMeet,
  car: ParkedCar | null,
  player: Vec2,
  driving: boolean,
): boolean {
  return (
    !driving &&
    !!car &&
    Math.hypot(car.at[0] - meet.at[0], car.at[1] - meet.at[1]) <= 5 &&
    Math.hypot(player[0] - car.at[0], player[1] - car.at[1]) <= 5
  );
}

/**
 * Records attendance, or null when not allowed or the slot is already taken.
 * Signed-in (non-guest) saves get only the journal; guests also earn fame XP
 * and coins, the reward being tied to the slot so it cannot repeat.
 */
export function recordCarMeet<
  T extends {
    car: ParkedCar | null;
    carMeets?: CarMeetJournal;
    progression: Progression;
    coins: number;
  },
>(
  save: T,
  meet: CarMeet,
  player: Vec2,
  driving: boolean,
  guest: boolean,
): T | null {
  if (
    !canAttendMeet(meet, save.car, player, driving) ||
    (save.carMeets?.slot ?? -1) >= meet.slot
  )
    return null;
  const attended = confirmCarMeet(save, meet.slot);
  if (!guest) return attended;
  const reward = addXp(
    {
      ...save.progression,
      city: { ...save.progression.city, "car-meet": meet.slot },
    },
    "fame",
    CAR_MEET_XP,
  );
  return {
    ...attended,
    progression: reward.progression,
    coins: earn(save.coins, reward.coins),
  };
}

/** Apply an acknowledged slot to the latest same-player save, even after changing cars. */
export function confirmCarMeet<T extends { carMeets?: CarMeetJournal }>(
  save: T,
  slot: number,
): T {
  if ((save.carMeets?.slot ?? -1) >= slot) return save;
  return {
    ...save,
    carMeets: { slot, attended: (save.carMeets?.attended ?? 0) + 1 },
  };
}

/** A stale device cannot erase a previously recorded attendance or reopen its slot. */
export function mergeCarMeetJournal(
  current: CarMeetJournal | undefined,
  incoming: CarMeetJournal | undefined,
): CarMeetJournal | undefined {
  if (!current) return incoming;
  if (!incoming) return current;
  const slot = Math.max(current.slot, incoming.slot);
  const attended = Math.max(current.attended, incoming.attended);
  return slot === current.slot && attended === current.attended
    ? current
    : { slot, attended };
}
