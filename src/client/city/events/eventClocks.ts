// The city's event clocks, used by the event components in this folder and by
// the club and runway code: the real clock, or with `?<flag>=<s>` held still
// `s` seconds into an event, so screenshots catch it however long the page
// takes to load. In development the dev panel can also skip a clock forward
// to an event's next start (`devStartEvent`, `devStartNight`). Schedules
// themselves are pure and live in src/game/city/events/.

import {
  POPUP_KINDS,
  POPUP_SLOT,
  popupSlotFrom,
  popupOffset,
  nextPopupIn,
  type PopupKind,
} from "../../../game/city/events/popups.ts";
import { SHOW_EVERY } from "../../../game/city/events/fireworks.ts";
import { PARADE_EVERY } from "../../../game/city/events/parade.ts";
import {
  HEIST_SLOT,
  heistOffset,
  heistSlotWith,
  nextHeistIn,
  type HeistOutcome,
} from "../../../game/city/events/heist.ts";
import {
  CHASE_SLOT,
  chaseOffset,
  nextChaseIn,
} from "../../../game/city/traffic/chase.ts";
import {
  FLASHMOB_SLOT,
  flashMobOffset,
  nextFlashMobIn,
} from "../../../game/city/events/flashMob.ts";
import {
  CELEBRITY_SLOT,
  celebrityOffset,
  nextCelebrityIn,
} from "../../../game/city/events/celebrity.ts";
import {
  STORM_SLOT,
  nextStormIn,
  stormOffset,
  stormSlotFrom,
} from "../../../game/city/weather/storm.ts";
import {
  BLACKOUT_SLOT,
  blackoutOffset,
  blackoutSlotFrom,
  nextBlackoutIn,
} from "../../../game/city/events/blackout.ts";
import {
  heldClock,
  toNextStart,
  wallSeconds,
} from "../../../game/core/clock.ts";
import { PRIDE_EVERY } from "../../../game/events/prideNight.ts";
import {
  DERBY_LAST_CALL_MS,
  contestSchedule,
} from "../../../game/events/contests.ts";
import { schedule } from "../../../game/events/events.ts";
import {
  THEMES,
  themeOfWeek,
  type FashionTheme,
} from "../../../game/events/fashionShow.ts";
import { locationSearch, readFlags } from "../../flags.ts";

/** The city events the dev panel can set off. */
export const DEV_EVENTS = [
  "fireworks",
  "parade",
  "pride",
  "heist",
  "chase",
  "flashmob",
  "celebrity",
  "storm",
  "blackout",
  ...POPUP_KINDS,
] as const;
export type DevEvent = (typeof DEV_EVENTS)[number];

/** Dev panel skips, seconds added to each clock (stay 0 unless `devStartEvent` runs). */
const skew: Record<DevEvent, number> = {
  fireworks: 0,
  parade: 0,
  pride: 0,
  heist: 0,
  chase: 0,
  flashmob: 0,
  celebrity: 0,
  storm: 0,
  blackout: 0,
  "street-performer": 0,
  "traveling-merchant": 0,
  "popup-party": 0,
};

/**
 * A schedule's clock in seconds: real wall time, or held by its URL flag,
 * plus any dev skip. `every` is the schedule's period (s), `lead` how far into
 * its slot the held event starts (0: on the slot) and `slot` which period
 * index the held clock sits in.
 */
function clockFor(
  flag: DevEvent,
  every: number,
  lead = 0,
  slot = 1000,
): () => number {
  const raw = new URLSearchParams(locationSearch()).get(flag);
  const preview = raw === null || raw.trim() === "" ? Number.NaN : Number(raw);
  if (!Number.isFinite(preview)) return () => wallSeconds() + skew[flag];
  const held = heldClock(every, lead + preview, wallSeconds, slot);
  return () => held.read() + skew[flag];
}

/** Resolves the slot and offset for previewing a heist with ?heistend=caught|escape. */
export function heistPreviewConfig(search = locationSearch()): {
  slot: number;
  lead: number;
} {
  const q = new URLSearchParams(search);
  const end = q.get("heistend");
  const outcome: HeistOutcome = end === "caught" ? "caught" : "escape";
  const slot = heistSlotWith(outcome, 1000);
  return { slot, lead: heistOffset(slot) };
}

/** Resolved once at load from the URL. */
const heistConfig = heistPreviewConfig();

/** The fireworks clock (`?fireworks=20` holds it 20 s into a show). */
export const showClock = clockFor("fireworks", SHOW_EVERY);
/** The parade clock (`?parade=20` holds it 20 s into a parade). */
export const paradeClock = clockFor("parade", PARADE_EVERY);
/** The clubs' Pride night clock (`?pride=20` holds it 20 s into one). */
export const prideClock = clockFor("pride", PRIDE_EVERY);
/** The heist clock (`?heist=20` holds it 20 s into slot 1000's heist, or
 * `?heistend=caught|escape` selects the first matching slot). */
export const heistClock = clockFor(
  "heist",
  HEIST_SLOT,
  heistConfig.lead,
  heistConfig.slot,
);
const chaseLead = chaseOffset(1000);
/** The chase clock (`?chase=20` holds it 20 s into slot 1000's chase). */
export const chaseClock = clockFor("chase", CHASE_SLOT, chaseLead, 1000);

/** The flash mob clock (`?flashmob=20` holds it 20 s into slot 1000's mob). */
export const flashMobClock = clockFor(
  "flashmob",
  FLASHMOB_SLOT,
  flashMobOffset(1000),
  1000,
);
/** The celebrity clock (`?celebrity=20` holds it 20 s into slot 1000's sighting). */
export const celebrityClock = clockFor(
  "celebrity",
  CELEBRITY_SLOT,
  celebrityOffset(1000),
  1000,
);

const stormSlot = stormSlotFrom(1000);
/** The storm clock (`?storm=20` holds it 20 s into the first storm at or
 * after slot 1000, rare as they are). */
export const stormClock = clockFor(
  "storm",
  STORM_SLOT,
  stormOffset(stormSlot),
  stormSlot,
);
const blackoutSlot = blackoutSlotFrom(1000);
/** The blackout clock (`?blackout=20` holds it 20 s into the first blackout
 * at or after slot 1000). */
export const blackoutClock = clockFor(
  "blackout",
  BLACKOUT_SLOT,
  blackoutOffset(blackoutSlot),
  blackoutSlot,
);

/** Debug previews use the same deterministic time windows as live clients. */
function makePopupClock(kind: PopupKind) {
  const slot = popupSlotFrom(kind, 1000);
  return clockFor(kind, POPUP_SLOT, popupOffset(slot), slot);
}
export const popupClocks = {
  "street-performer": makePopupClock("street-performer"),
  "traveling-merchant": makePopupClock("traveling-merchant"),
  "popup-party": makePopupClock("popup-party"),
};

/** Each event's clock and the seconds from a time to its next start. */
const CLOCKS: Record<
  DevEvent,
  { read: () => number; toNext: (t: number) => number }
> = {
  fireworks: { read: showClock, toNext: (t) => toNextStart(t, SHOW_EVERY) },
  parade: { read: paradeClock, toNext: (t) => toNextStart(t, PARADE_EVERY) },
  pride: { read: prideClock, toNext: (t) => toNextStart(t, PRIDE_EVERY) },
  heist: { read: heistClock, toNext: nextHeistIn },
  chase: { read: chaseClock, toNext: nextChaseIn },
  flashmob: { read: flashMobClock, toNext: nextFlashMobIn },
  celebrity: { read: celebrityClock, toNext: nextCelebrityIn },
  storm: { read: stormClock, toNext: nextStormIn },
  blackout: { read: blackoutClock, toNext: nextBlackoutIn },
  "street-performer": {
    read: popupClocks["street-performer"],
    toNext: (t) => nextPopupIn("street-performer", t),
  },
  "traveling-merchant": {
    read: popupClocks["traveling-merchant"],
    toNext: (t) => nextPopupIn("traveling-merchant", t),
  },
  "popup-party": {
    read: popupClocks["popup-party"],
    toNext: (t) => nextPopupIn("popup-party", t),
  },
};

/** Dev panel: skip an event's clock to the start of its next run. */
export function devStartEvent(event: DevEvent): void {
  const { read, toNext } = CLOCKS[event];
  skew[event] += toNext(read());
}

/** Dev panel skip for the club nights, ms. */
let nightSkew = 0;
const nightListeners = new Set<() => void>();

/** Calls `fn` whenever the dev panel moves the nights' clock. */
export function onNightSkip(fn: () => void): () => void {
  nightListeners.add(fn);
  return () => nightListeners.delete(fn);
}

/**
 * The club nights' clock, in epoch ms: the real time, or with
 * `?night=latin-night` (any CLUB_NIGHTS id) set an hour into that night's
 * next run, so a screenshot or a test can see it on any day of the week.
 */
export const nightClock: () => number = (() => {
  const id = new URLSearchParams(locationSearch()).get("night");
  const row = schedule(Date.now()).find((r) => r.id === id);
  const offset = !row || row.on ? 0 : row.inMs + 3_600_000;
  return () => Date.now() + offset + nightSkew;
})();

/** Dev panel: skip the nights' clock a minute into `id`'s next run. */
export function devStartNight(id: string): void {
  const row = schedule(nightClock()).find((r) => r.id === id);
  if (!row || row.on) return;
  nightSkew += row.inMs + 60_000;
  for (const fn of nightListeners) fn();
}

// Offset 15 minutes into a 1-hour contest window when forced with `?contest=<id>`.
const CONTEST_PREVIEW_LEAD_MS = 15 * 60_000;
const CONTEST_WINDOW_MS = 60 * 60_000;

/**
 * Ms offset that holds `now` inside an enterable active window for the contest
 * named in `?contest=<id>` (0 when absent or already open past last call).
 */
export function contestOffsetFor(search: string, now: number): number {
  const id = readFlags(search).contest;
  if (!id) return 0;
  const row = contestSchedule(now).find((r) => r.id === id);
  if (!row) return 0;
  if (!row.on) return row.inMs + CONTEST_PREVIEW_LEAD_MS;
  // Avoid landing inside last call when a real derby is nearly over.
  if (row.leftMs <= DERBY_LAST_CALL_MS) {
    return row.leftMs - (CONTEST_WINDOW_MS - CONTEST_PREVIEW_LEAD_MS);
  }
  return 0;
}

/**
 * The fishing contests' clock, in epoch ms: real time, or with
 * `?contest=marina-derby` shifted 15 minutes into an enterable window.
 */
export const contestClock: () => number = (() => {
  const offset = contestOffsetFor(locationSearch(), Date.now());
  return () => Date.now() + offset;
})();

/** The runway theme for `ms`: this week's, or with `?theme=y2k` (any THEMES
 * id) that one, so a screenshot or a test can see any of them. */
export function themeFor(search: string, ms: number): FashionTheme {
  const id = new URLSearchParams(search).get("theme");
  return THEMES.find((t) => t.id === id) ?? themeOfWeek(ms);
}

/** This week's Catwalk theme (or the `?theme=` override), read when asked. */
export const themeNow = (): FashionTheme =>
  themeFor(locationSearch(), Date.now());
