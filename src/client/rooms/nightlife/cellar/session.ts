// The Cellar 214 pouring session: the flight state and the timed hold, over
// the pure rules in `game/minigames/winePour.ts`, paying tickets at the prize
// desk. Read by ./PourPanel.tsx (the overlay) and ../WineBar.tsx (the glass).
import {
  flightOver,
  flightScore,
  levelAfter,
  newFlight,
  pour,
  type Flight,
} from "../../../../game/minigames/winePour.ts";
import { award } from "../../../ui/state/prizeDesk.ts";
import { createStore } from "../../shared/store.ts";

/** A flight at Cellar 214: `pouring` is when the current hold began
 * (performance.now()), or null between pours. */
interface State {
  on: boolean;
  flight: Flight;
  pouring: number | null;
}

/** The idle state: no flight on. Shared and never mutated (stores replace state). */
const OFF: State = {
  on: false,
  flight: newFlight(),
  pouring: null,
};

/** The session store; `cellar.use()` in React, `cellar.get()` in frame loops. */
export const cellar = createStore(OFF);

/** Begins a fresh flight (also the "Pour another" restart). */
export const start = () =>
  cellar.set({ on: true, flight: newFlight(), pouring: null });
/** Ends the session, discarding an unfinished flight (no tickets are paid). */
export const leave = () => cellar.set(OFF);

/** Starts a pour at `now` (performance.now()); ignored if no flight is on, the flight is over or a pour is already running. */
export function hold(now: number) {
  const s = cellar.get();
  if (!s.on || flightOver(s.flight) || s.pouring !== null) return;
  cellar.set({ pouring: now });
}

/**
 * Ends the pour started by `hold`: the elapsed seconds set the glass's level
 * (see `pour`). Finishing the fifth glass pays the flight score at the prize
 * desk, once, because `flightOver` stops further holds.
 */
export function release(now: number) {
  const s = cellar.get();
  if (s.pouring === null) return;
  const flight = pour(s.flight, (now - s.pouring) / 1000);
  cellar.set({ flight, pouring: null });
  if (flightOver(flight)) award("wine-pour", flightScore(flight));
}

/** How full the current glass is right now. */
export function levelNow(now: number): number {
  const s = cellar.get();
  if (s.pouring === null) return 0;
  return levelAfter(s.flight.pours.length, (now - s.pouring) / 1000);
}
