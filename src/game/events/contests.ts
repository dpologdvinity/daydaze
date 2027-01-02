// Fishing contest (Marina Derby) save types, validator, weekly UTC schedule,
// seeded NPC angler field, entry/last-call/grace rules, and podium payouts.
// Pure: no React, no three.js, no wall-clock defaults.

import { CASTS, SPECIES, speciesFor } from "../minigames/fishing.ts";
import type { RoomId } from "../rooms.ts";
import { DAY, HOUR, WEEK, intoWeek } from "./events.ts";

/** Most contest windows kept in the save; older ones are pruned after latching `trophy`. */
export const CONTEST_HISTORY = 8;

/** Coin entry fee charged once per window when entering the Marina Derby. */
export const DERBY_FEE = 10;

/** Entry closes this many ms before a derby window ends so tickets stay usable. */
export const DERBY_LAST_CALL_MS = 3 * 60_000;

/** A trip started inside the window still counts if it ends within this grace period after close. */
export const DERBY_GRACE_MS = 3 * 60_000;

/** Podium coin bonuses for 1st, 2nd, and 3rd place before the participation payout. */
export const DERBY_PRIZES = [120, 60, 30] as const;

/** Participation coin payout for finishing any entered derby trip (1st pays 125, 4th-6th pay 5). */
export const DERBY_SHOWED_UP = 5;

/** Known contest identifiers. */
export type ContestId = "marina-derby";

/** One weekly UTC slot during which a contest window is open. */
export type ContestSlot = {
  /** UTC weekday (0 Sunday … 6 Saturday). */
  day: number;
  /** UTC hour the window starts (0..23). */
  startHour: number;
  /** Window duration in hours. */
  hours: number;
};

/** Static definition of one recurring contest. */
export type ContestSpec = {
  id: ContestId;
  label: string;
  /** Room hosting the contest. */
  room: RoomId;
  /** Display location for calendar and harbormaster copy. */
  where: string;
  /** Weekly UTC windows. */
  slots: readonly ContestSlot[];
};

/** All recurring fishing contests. Three weekly UTC windows spread across time zones. */
export const CONTESTS: readonly ContestSpec[] = [
  {
    id: "marina-derby",
    label: "Marina Derby",
    room: "marina",
    where: "at Starboard Marina",
    slots: [
      { day: 6, startHour: 16, hours: 1 }, // Saturday 16:00–17:00 UTC
      { day: 0, startHour: 22, hours: 1 }, // Sunday 22:00–23:00 UTC
      { day: 3, startHour: 2, hours: 1 }, // Wednesday 02:00–03:00 UTC
    ],
  },
];

/** Calendar row shape for contests (parallel to `ScheduleRow` in events.ts). */
export type ContestScheduleRow = {
  id: ContestId;
  label: string;
  room: RoomId;
  where: string;
  on: boolean;
  /** Milliseconds until it starts; 0 while it's on. */
  inMs: number;
  /** Milliseconds until it ends, while it's on; 0 otherwise. */
  leftMs: number;
};

/** Bounds and stable key for an active contest occurrence. */
export type ActiveWindow = {
  /** Stable occurrence key, e.g. `marina-derby:2026-12-19T16Z`. */
  id: string;
  /** Window start timestamp, epoch ms UTC (inclusive). */
  startMs: number;
  /** Window end timestamp, epoch ms UTC (exclusive). */
  endMs: number;
};

/** One NPC angler entry on the derby leaderboard. */
export type AnglerEntry = {
  name: string;
  /** Total 5-cast weight, kg to a tenth. */
  kg: number;
};

/** Result of recording a finished derby trip catch. */
export type ContestCatchResult = {
  contests: ContestsSave;
  /** 1-based rank against the NPC field (ties go to the player). */
  place: number;
  /** Total coin payout (podium bonus plus `DERBY_SHOWED_UP`). */
  coins: number;
  /** Window id the catch was recorded under. */
  windowId: string;
};

/** One derby window's result. */
export type ContestWindow = {
  /** She entered the window. */
  entered: boolean;
  /** Her best catch in it, kilograms; null for none. */
  kg: number | null;
};

/** The persisted contest state. */
export type ContestsSave = {
  /** Results by window id; ids sort in time order, so pruning keeps the newest. */
  windows: Record<string, ContestWindow>;
  /** The derby trophy, latched for good once won (survives pruning). */
  trophy: boolean;
};

// The empty save (copied before use so callers never share `windows`).
const NO_CONTESTS: ContestsSave = { windows: {}, trophy: false };

// Handwritten fictional anglers standing along the cross dock during a derby.
const ANGLER_NAMES = [
  "Capt. Marge Bellamy",
  "Tomasz Kowalski",
  "Nadia Osei",
  "Jun-ho Park",
  "Rosa Delgado",
] as const;

// Smooth field weight range (kg): spans 4..28 kg with leaders typically 12..24 kg,
// guaranteeing a 40 kg Sunset marlin trip always places 1st without capping pile-ups.
const FIELD_MIN_KG = 4;
const FIELD_SPAN_KG = 24;
const FIELD_SCALE_KG = 18;
// Mid-to-far marina cast reach (meters) so the NPC field hooks varied species.
const NPC_CAST_MIN_M = 16;
const NPC_CAST_SPAN_M = 10;

// Maximum valid window id length enforced by `cleanContests`.
const MAX_WINDOW_ID_LEN = 64;

/** Type guard for known contest ids (e.g. from `?contest=` query flags). */
export function isContestId(value: string | null): value is ContestId {
  return value !== null && CONTESTS.some((c) => c.id === value);
}

// Look up a contest spec by id.
function contestSpec(id: ContestId): ContestSpec {
  return CONTESTS.find((c) => c.id === id) ?? CONTESTS[0];
}

// FNV-1a 32-bit hash so a string windowId seeds the NPC field deterministically.
function hashString(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

// Small deterministic PRNG (mulberry32) in [0, 1).
function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Formats the stable UTC occurrence key for a contest window start timestamp
 * (e.g. `marina-derby:2026-12-19T16Z`). Keys sort lexicographically in time order.
 */
export function formatWindowId(id: ContestId, startMs: number): string {
  const d = new Date(startMs);
  const yyyy = d.getUTCFullYear();
  const mm = String(d.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(d.getUTCDate()).padStart(2, "0");
  const hh = String(d.getUTCHours()).padStart(2, "0");
  return `${id}:${yyyy}-${mm}-${dd}T${hh}Z`;
}

/**
 * Returns the active `{ startMs, endMs }` UTC window containing `ms` for the
 * given weekly slots, or null if none is open. Handles week wrap (Sun→Mon,
 * Sat→Sun), year end, and slots straddling midnight UTC cleanly via `intoWeek`.
 */
export function slotWindowAt(
  slots: readonly ContestSlot[],
  ms: number,
): { startMs: number; endMs: number } | null {
  if (!Number.isFinite(ms)) return null;
  const t = intoWeek(ms);
  for (const slot of slots) {
    const slotStart = slot.day * DAY + slot.startHour * HOUR;
    const length = slot.hours * HOUR;
    const since = (((t - slotStart) % WEEK) + WEEK) % WEEK;
    if (since < length) {
      const startMs = ms - since;
      return { startMs, endMs: startMs + length };
    }
  }
  return null;
}

// Epoch ms of the next slot start strictly after `ms`.
function nextSlotStart(slots: readonly ContestSlot[], ms: number): number {
  const t = intoWeek(ms);
  const waits = slots.map((slot) => {
    const slotStart = slot.day * DAY + slot.startHour * HOUR;
    return (((slotStart - t) % WEEK) + WEEK) % WEEK || WEEK;
  });
  return ms + Math.min(...waits);
}

/** The active window (with stable id and UTC bounds) at `ms`, or null if closed. */
export function activeWindow(id: ContestId, ms: number): ActiveWindow | null {
  const bounds = slotWindowAt(contestSpec(id).slots, ms);
  if (!bounds) return null;
  return {
    id: formatWindowId(id, bounds.startMs),
    startMs: bounds.startMs,
    endMs: bounds.endMs,
  };
}

/** Whether contest `id` has a window open at epoch `ms`. */
export function contestOn(id: ContestId, ms: number): boolean {
  return activeWindow(id, ms) !== null;
}

/** Stable key for the occurrence open at `ms`, or null if closed. */
export function contestWindowId(id: ContestId, ms: number): string | null {
  return activeWindow(id, ms)?.id ?? null;
}

/** Every contest with its active status and countdown, active first then soonest. */
export function contestSchedule(ms: number): ContestScheduleRow[] {
  return CONTESTS.map((c) => {
    const bounds = slotWindowAt(c.slots, ms);
    const on = bounds !== null;
    return {
      id: c.id,
      label: c.label,
      room: c.room,
      where: c.where,
      on,
      inMs: on ? 0 : nextSlotStart(c.slots, ms) - ms,
      leftMs: on ? bounds.endMs - ms : 0,
    };
  }).sort((a, b) => Number(b.on) - Number(a.on) || a.inMs - b.inMs);
}

/**
 * Generates the deterministic 5-angler NPC field for `windowId`, drawn from the
 * marina species table at `CASTS` casts and smoothly scaled into 4..28 kg
 * (leaders usually 12..24 kg). Sorted descending by weight, then by name.
 */
export function fieldFor(windowId: string): AnglerEntry[] {
  const rng = mulberry32(hashString(windowId));
  return ANGLER_NAMES.map((name) => {
    let raw = 0;
    for (let c = 0; c < CASTS; c++) {
      const distance = NPC_CAST_MIN_M + rng() * NPC_CAST_SPAN_M;
      const fish = speciesFor(rng() * 10_000, distance, SPECIES);
      raw += fish.kg[0] + (fish.kg[1] - fish.kg[0]) * rng();
    }
    const kg =
      Math.round(
        (FIELD_MIN_KG + FIELD_SPAN_KG * (1 - Math.exp(-raw / FIELD_SCALE_KG))) *
          10,
      ) / 10;
    return { name, kg };
  }).sort((a, b) => b.kg - a.kg || a.name.localeCompare(b.name));
}

/** 1-based rank for a catch weight against the field; ties go to the player. */
export function placing(kg: number, field: readonly AnglerEntry[]): number {
  let ahead = 0;
  for (const angler of field) {
    if (angler.kg > kg) ahead++;
  }
  return ahead + 1;
}

/**
 * True when the window is open, NOT within the last `DERBY_LAST_CALL_MS` (3 min)
 * before close, and no record exists for that window yet.
 */
export function canEnterContest(
  contests: ContestsSave,
  id: ContestId,
  ms: number,
): boolean {
  const win = activeWindow(id, ms);
  if (!win) return false;
  if (win.endMs - ms <= DERBY_LAST_CALL_MS) return false;
  return !Object.hasOwn(contests.windows, win.id);
}

/**
 * Records entry into `windowId`. Idempotent: returns `contests` unchanged
 * (same reference) when `windowId` is invalid or a record already exists,
 * whatever its `kg`, so callers can skip charging `DERBY_FEE` and never reset a score.
 */
export function enterContest(
  contests: ContestsSave,
  windowId: string,
): ContestsSave {
  if (windowId.length === 0 || windowId.length > MAX_WINDOW_ID_LEN) {
    return contests;
  }
  if (Object.hasOwn(contests.windows, windowId)) {
    return contests;
  }
  return cleanContests({
    windows: {
      ...contests.windows,
      [windowId]: { entered: true, kg: null },
    },
    trophy: contests.trophy,
  });
}

/**
 * Records a finished fishing trip catch against the window containing `startedAt`.
 * Requires an existing entry with `kg === null` and `finishedAt` between `startedAt`
 * and `endMs + DERBY_GRACE_MS`. Latches `trophy: true` for 1st place BEFORE pruning
 * `windows` to `CONTEST_HISTORY`. Returns null when ineligible or already scored.
 */
export function recordContestCatch(
  contests: ContestsSave,
  id: ContestId,
  startedAt: number,
  finishedAt: number,
  kg: number,
): ContestCatchResult | null {
  if (!Number.isFinite(kg) || kg < 0) return null;
  if (!Number.isFinite(finishedAt) || finishedAt < startedAt) return null;
  const win = activeWindow(id, startedAt);
  if (!win) return null;
  if (finishedAt > win.endMs + DERBY_GRACE_MS) return null;
  const record = Object.hasOwn(contests.windows, win.id)
    ? contests.windows[win.id]
    : undefined;
  if (!record || !record.entered || record.kg !== null) return null;

  const place = placing(kg, fieldFor(win.id));
  const coins = (DERBY_PRIZES[place - 1] ?? 0) + DERBY_SHOWED_UP;
  // Latch trophy before pruning so a 1st-place win is never lost past CONTEST_HISTORY.
  const trophy = contests.trophy || place === 1;
  const next = cleanContests({
    windows: {
      ...contests.windows,
      [win.id]: { entered: true, kg },
    },
    trophy,
  });
  return { contests: next, place, coins, windowId: win.id };
}

/** Whether the player has permanently earned the Marina Derby trophy. */
export function hasDerbyTrophy(contests: ContestsSave): boolean {
  return contests.trophy;
}

/** Validates stored contest state, pruning `windows` to the last 8 after preserving `trophy`. */
export function cleanContests(value: unknown): ContestsSave {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return { ...NO_CONTESTS, windows: {} };
  }
  const rawWindows: unknown = Reflect.get(value, "windows");
  const trophy = Reflect.get(value, "trophy") === true;
  // Keep only well-formed windows; anything malformed is silently dropped.
  const entries: [string, ContestWindow][] = [];
  if (
    typeof rawWindows === "object" &&
    rawWindows !== null &&
    !Array.isArray(rawWindows)
  ) {
    for (const [id, entry] of Object.entries(rawWindows)) {
      // window ids are short strings; reject empty or oversized keys
      if (id.length === 0 || id.length > MAX_WINDOW_ID_LEN) continue;
      if (typeof entry !== "object" || entry === null) continue;
      const entered: unknown = Reflect.get(entry, "entered");
      const kg: unknown = Reflect.get(entry, "kg");
      if (typeof entered !== "boolean") continue;
      if (
        kg !== null &&
        !(typeof kg === "number" && Number.isFinite(kg) && kg >= 0)
      ) {
        continue;
      }
      entries.push([id, { entered, kg }]);
    }
  }
  // sort by id so the newest windows are last, then keep the last CONTEST_HISTORY
  entries.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  const kept =
    entries.length > CONTEST_HISTORY
      ? entries.slice(-CONTEST_HISTORY)
      : entries;
  return {
    windows: Object.fromEntries(kept),
    trophy,
  };
}
