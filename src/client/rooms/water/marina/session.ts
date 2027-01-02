// Reusable fishing session for all spots (marina, boardwalk, farm, forest,
// open water): cast, wait for a bite, hook it in the window, tally the trip
// by `src/game/minigames/fishing.ts`. A module-level store: `./FishingPanel.tsx`
// reads it, and the 3D scene (`../../shared/Fishing.tsx`) calls `tick`. All
// times are `performance.now()` milliseconds. Landed fish go to the journal
// through `./fishJournalDesk.ts`.
import {
  addCatch,
  biteDelay,
  castDistance,
  FISHING_SPOTS,
  HOOK_WINDOW,
  NEW_TRIP,
  strike,
  tripKg,
  tripOver,
  type Catch,
  type FishingSpotId,
  type Trip,
} from "../../../../game/minigames/fishing.ts";
import { fullCastOdds } from "../../../../game/hobbies/fishJournal.ts";
import { award } from "../../../ui/state/prizeDesk.ts";
import { playSoundFile, preloadSounds } from "../../../../audio/soundFiles.ts";
import { driving } from "../../../world/driving.ts";
import { contestClock } from "../../../city/events/eventClocks.ts";
import { createStore } from "../../shared/store.ts";
import { derbyDesk } from "./derbyDesk.ts";
import { fishJournalDesk } from "./fishJournalDesk.ts";

/**
 * Five casts off the spot. Press to start the power sweeping, press to cast;
 * the bobber flies out and floats; when it dips, strike. Striking before the
 * dip spooks the fish.
 */
export type Phase =
  "off" | "power" | "flying" | "waiting" | "bite" | "result" | "over";

/** Seconds the bobber flies after the cast. */
export const FLIGHT = 1.1;
/** Seconds a catch's result shows before the next cast starts. */
const SHOW = 2.4;

/** The session's state: the phase, the spot, the trip so far, and the numbers
 * of the cast in progress (`power` 0..1, `distance` in game units from the
 * spot's cast range, `seed` for the bite and fish choice). */
interface State {
  phase: Phase;
  spot: FishingSpotId;
  trip: Trip;
  since: number;
  /** Epoch ms (from `contestClock()`) when the trip started, for derby grace. */
  startedAtMs: number;
  power: number;
  distance: number;
  seed: number;
  biteAt: number;
  last: Catch | null;
}

const OFF: State = {
  phase: "off",
  spot: "marina",
  trip: NEW_TRIP,
  /** performance.now() the current phase started. */
  since: 0,
  startedAtMs: 0,
  power: 0,
  distance: 0,
  seed: 0,
  /** performance.now() the fish bites. */
  biteAt: 0,
  last: null,
};

/** The live session store; `use()` in React, `get()` in frame loops. */
export const fishing = createStore(OFF);

/** The sweeping cast power at `now`: 0 to 1 and back, one swing every 2.2 s
 * (starting from 0 at `since`). */
export function powerAt(now: number, since: number): number {
  return 0.5 - Math.cos(((now - since) / 1000) * Math.PI * 0.9) * 0.5;
}

/**
 * Begins a trip at `spot`. Returns false (and does nothing) when the boardwalk
 * spot is asked for while the player is driving or a passenger; otherwise
 * preloads the fishing sounds and enters the power phase.
 */
export function start(now: number, spot: FishingSpotId = "marina"): boolean {
  if (spot === "boardwalk") {
    if (driving.session || driving.passenger) return false;
    if (driving.request === "city-drive") driving.request = null;
  }
  preloadSounds([
    "fish-cast",
    "fish-lure",
    "fish-reel",
    "fish-land",
    "fish-rare",
  ]);
  fishing.set({
    ...OFF,
    spot,
    phase: "power",
    since: now,
    startedAtMs: contestClock(),
  });
  return true;
}

/** Reels in and leaves at once; no award, and the trip is discarded. */
export function leave() {
  fishing.set(OFF);
}

/** Records a catch: journal and sounds for a landed fish (a rarer sound for
 * species under 8% odds on a full cast), then the result phase. */
function land(c: Catch, now: number) {
  const s = fishing.get();
  if (c.outcome === "landed") {
    fishJournalDesk.get().record?.(s.spot, c);
    void playSoundFile("fish-land", 0.65);
    const fish = FISHING_SPOTS[s.spot].species.find(
      (species) => species.name === c.species,
    );
    if (fish && fullCastOdds(s.spot, fish) < 0.08)
      void playSoundFile("fish-rare", 0.45);
  }
  fishing.set({
    phase: "result",
    trip: addCatch(s.trip, c),
    last: c,
    since: now,
  });
}

/** The one button: casts in the power phase, strikes while waiting (too soon,
 * `-1`) or biting (reaction time in seconds), and starts a new trip when over.
 * `seen` is the phase the button showed when pressed: a press made on a
 * label the screen hadn't caught up from yet is dropped. */
export function press(now: number, seen?: Phase) {
  const s = fishing.get();
  if (seen !== undefined && seen !== s.phase) return;
  const spotDef = FISHING_SPOTS[s.spot];
  if (s.phase === "power") {
    const power = powerAt(now, s.since);
    void playSoundFile("fish-cast", 0.65);
    fishing.set({
      phase: "flying",
      power,
      distance: castDistance(power, spotDef.castRange),
      seed: Math.floor(Math.random() * 1e6),
      since: now,
    });
  } else if (s.phase === "waiting") {
    void playSoundFile("fish-reel", 0.45);
    land(strike(s.seed, s.distance, -1, spotDef.species), now);
  } else if (s.phase === "bite") {
    void playSoundFile("fish-reel", 0.45);
    land(
      strike(s.seed, s.distance, (now - s.biteAt) / 1000, spotDef.species),
      now,
    );
  } else if (s.phase === "over") start(now, s.spot);
}

/** The scene calls this each frame: land the bobber, bring the bite, let a
 * missed one go (a strike after the hook window is a lost fish), and move on
 * after each catch; after the last cast it awards the trip's kilograms once. */
export function tick(now: number) {
  const s = fishing.get();
  const spotDef = FISHING_SPOTS[s.spot];
  if (s.phase === "flying" && now - s.since >= FLIGHT * 1000) {
    void playSoundFile("fish-lure", 0.6);
    fishing.set({
      phase: "waiting",
      since: now,
      biteAt: now + biteDelay(s.seed) * 1000,
    });
  } else if (s.phase === "waiting" && now >= s.biteAt) {
    void playSoundFile("fish-land", 0.28);
    fishing.set({ phase: "bite", since: now });
  } else if (s.phase === "bite" && now > s.biteAt + HOOK_WINDOW * 1000)
    land(strike(s.seed, s.distance, HOOK_WINDOW + 1, spotDef.species), now);
  else if (s.phase === "result" && now - s.since >= SHOW * 1000) {
    if (tripOver(s.trip)) {
      const kg = tripKg(s.trip);
      award("fishing", kg);
      if (s.spot === "marina") {
        derbyDesk.get().recordCatch?.(s.startedAtMs, contestClock(), kg);
      }
      fishing.set({ phase: "over", since: now });
    } else fishing.set({ phase: "power", since: now });
  }
}
