// The first session's "night out": three optional short activities, one per
// progression ladder, that a new player can pick after choosing a name and
// look. Each is an existing 13+ venue with a quick first success whose normal
// prize and XP pay out (no starter bonus, so nothing can be granted twice).
// This file is pure: the picked path and whether it is finished live in the
// save (`firstNight`, validated here); `client/ui/panels/FirstNight.tsx` draws
// the guide. Completion is the ordinary prize for one of the three games.
import type { PrizeGame } from "./economy/prizes.ts";
import { isRecord } from "./core/typed.ts";
import type { RoomId } from "./core/roomTypes.ts";
import type { Ladder } from "./progression/progression.ts";

/** One guided activity. */
export type NightPath = {
  ladder: Ladder;
  /** Card title: the ladder and the place. */
  title: string;
  /** What the venue is, in one line. */
  blurb: string;
  /** The venue room, whose city door is on the map. */
  room: RoomId;
  /** The prize game whose payout completes the path. */
  game: PrizeGame;
  /** The venue button that starts it. */
  action: string;
  /** Brief controls, shown on arrival. */
  controls: string;
};

/** Street, Fame and Hustle: each a short walk from the downtown spawn, with no
 * opening hours (Espresso Lab and the ramen shop close at night). */
export const NIGHT_PATHS: readonly NightPath[] = [
  {
    ladder: "street",
    title: "Street: Splat City",
    blurb: "Sixty seconds of paintball.",
    room: "paintball",
    game: "paintball",
    action: "Gear up",
    controls: "Tap rivals when they lean out of cover; stay behind yours.",
  },
  {
    ladder: "fame",
    title: "Fame: Karaoke Loft",
    blurb: "Take the mic and sing one song.",
    room: "karaoke",
    game: "karaoke",
    action: "Sing a song",
    controls: "Hit J, K or L (or tap a lane) as each note reaches the line.",
  },
  {
    ladder: "hustle",
    title: "Hustle: Belt Sushi Yard",
    blurb: "Grab plates off the belt for one minute.",
    room: "sushi-bar",
    game: "sushi",
    action: "Catch some sushi",
    controls: "Tap Grab when a plate your ticket wants is in reach.",
  },
];

/** The saved first-night state. `path` is the chosen activity (null when none
 * is picked or it was dismissed); `done` flips once and never back. */
export type FirstNight = { path: Ladder | null; done: boolean };

/** The path for a ladder, if one is chosen. */
export function pathFor(ladder: Ladder | null): NightPath | undefined {
  return NIGHT_PATHS.find((p) => p.ladder === ladder);
}

/** A saved value, or undefined when it is missing or malformed (old saves
 * have none, and a player without one is never prompted). */
export function cleanFirstNight(value: unknown): FirstNight | undefined {
  if (!isRecord(value) || typeof value.done !== "boolean") return undefined;
  if (value.path === null) return { path: null, done: value.done };
  const hit = NIGHT_PATHS.find((p) => p.ladder === value.path);
  return hit ? { path: hit.ladder, done: value.done } : undefined;
}

/** Choose, switch (or with null, dismiss) the path. A finished night stays finished. */
export function pickNightPath(
  n: FirstNight | undefined,
  ladder: Ladder | null,
): FirstNight {
  if (n?.done) return n;
  return { path: ladder, done: false };
}

/** A paid game finishes the night when a path is chosen and the game is one of
 * the three; anything else (or an already finished night) returns `n` itself. */
export function completeNight(
  n: FirstNight | undefined,
  game: PrizeGame,
): FirstNight | undefined {
  if (!n || n.done || n.path === null) return n;
  const hit = NIGHT_PATHS.find((p) => p.game === game);
  return hit ? { path: hit.ladder, done: true } : n;
}

/** `completeNight` applied to a save-shaped object; the same object comes back
 * when nothing changed, so it composes with other save updates in one write. */
export function withNightDone<T extends { firstNight?: FirstNight }>(
  s: T,
  game: PrizeGame,
): T {
  const next = completeNight(s.firstNight, game);
  return next === s.firstNight || !next ? s : { ...s, firstNight: next };
}
