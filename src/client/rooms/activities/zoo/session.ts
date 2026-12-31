// The zoo's client session for the safari photo hunt: what the scene saw last
// frame (its clock and where the player stands and faces), written by
// `../Zoo.tsx` and read when the player presses Snap, plus the module-level
// hunt store `SafariPanel.tsx` renders. Pure hunt rules (listing, framing,
// scoring) live in `src/game/venues/outdoors/safari.ts`; this file only
// feeds them the live positions and pays the prize. All `now` arguments are
// the same millisecond clock (`performance.now()`).
import {
  finalScore,
  HUNT_SECONDS,
  huntDone,
  newHunt,
  snap,
  SPECIES,
  type Hunt,
} from "../../../../game/venues/outdoors/safari.ts";
import type { Species } from "../../../../game/venues/outdoors/zoo.ts";
import type { Vec2 } from "../../../../game/core/walk.ts";
import { playClick } from "../../../../audio/worldSounds.ts";
import { award } from "../../../ui/state/prizeDesk.ts";
import { createStore } from "../../shared/store.ts";

/** What the zoo scene saw last frame: its clock (the animals' time) and
 * where the player stands and faces. Written by the scene, read by Snap. */
export const zooView: { t: number; from: [number, number]; yaw: number } = {
  t: 0,
  from: [0, 0],
  yaw: 0,
};

/** Where each animal stands right now; every animal registers one entry and
 * keeps its `at` current, so a snap sees where they really are. */
export const zooAnimals = new Set<{ kind: Species; at: Vec2 }>();

/** The idle hunt, also the template `start` and `leave` reset to. */
const OFF: {
  /** A hunt is running or just finished (until `leave`). */
  on: boolean;
  /** Clock (ms) when the hunt began. */
  start: number;
  hunt: Hunt;
  /** Result line of the latest snap, for the panel. */
  last: string | null;
  /** The hunt ended (list done or time out); further snaps are ignored. */
  over: boolean;
  /** The score the hunt ended on, time bonus and all. */
  final: number;
} = {
  on: false,
  start: 0,
  hunt: newHunt(1),
  last: null,
  over: false,
  final: 0,
};

/** The hunt state the panel renders. Replaced, never mutated. */
export const safari = createStore(OFF);

/** Seconds left in the hunt at `now`; negative once time is up. Meaningless
 * (large negative) while no hunt has started. */
export const secondsLeft = (now: number) =>
  HUNT_SECONDS - (now - safari.get().start) / 1000;

/** Begins a hunt at `now`, seeding the animal list from the clock. */
export function start(now: number) {
  safari.set({
    ...OFF,
    on: true,
    start: now,
    hunt: newHunt(Math.floor(now) % 100_000),
  });
}

/** Drops the hunt without a prize (leaving the panel or the zoo). */
export function leave() {
  safari.set(OFF);
}

/** The display name of a species id; falls back to the id itself. */
const label = (id: string) => SPECIES.find((s) => s.id === id)?.label ?? id;

/** Ends the hunt: stores the final score (time bonus only when every animal
 * was shot) and awards it as the "safari" prize. Callers guard against a
 * second call. */
function finish(now: number, hunt: Hunt) {
  const final = finalScore(hunt, secondsLeft(now));
  safari.set({ over: true, final });
  award("safari", final);
}

/** The Snap button: photographs whatever is framed from where the player
 * stands and faces, scoring the listed animals it catches. */
export function press(now: number) {
  const s = safari.get();
  if (!s.on || s.over) return;
  playClick();
  const { hunt, got } = snap(s.hunt, zooView.from, zooView.yaw, [
    ...zooAnimals,
  ]);
  safari.set({
    hunt,
    last: got.length
      ? `Got it: ${got.map(label).join(" and ")}!`
      : "Nothing on your list in that shot. Face one and get closer.",
  });
  if (huntDone(hunt)) finish(now, hunt);
}

/** Ends the hunt when time runs out, once. */
export function tick(now: number) {
  const s = safari.get();
  if (s.on && !s.over && secondsLeft(now) <= 0) finish(now, s.hunt);
}
