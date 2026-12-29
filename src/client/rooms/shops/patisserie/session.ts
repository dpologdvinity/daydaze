// The macaron tower session: a sliding macaron dropped onto the stack, over
// the pure rules in `src/game/minigames/macaronTower.ts`, paying tickets at the
// prize desk. Module-level state read by ./TowerPanel.tsx and by the tower
// and slider drawn in ../Patisserie.tsx.
import { serviceIsOpen } from "../../../city/weather/daylight.ts";
import {
  drop,
  newTower,
  sliderAt,
  towerScore,
} from "../../../../game/minigames/macaronTower.ts";
import { award } from "../../../ui/state/prizeDesk.ts";
import { createStore } from "../../shared/store.ts";

/**
 * The idle (and initial) state of the tower session. While `on`, each macaron
 * sweeps from when the last one landed (`since`, a performance.now() stamp);
 * `perfect` is whether the last drop was dead center.
 */
const OFF = {
  on: false,
  tower: newTower(),
  since: 0,
  perfect: false,
};

/** The shared tower store. */
export const tower = createStore(OFF);

/** Starts a fresh tower at `now` (performance.now()); does nothing while the patisserie is closed. */
export function start(now: number) {
  if (!serviceIsOpen("patisserie")) return;
  tower.set({ on: true, tower: newTower(), since: now, perfect: false });
}

/** Abandons the tower. Nothing is awarded: tickets are paid only when a tower topples. */
export function leave() {
  tower.set(OFF);
}

/** Where the sliding macaron is now, in tower units. */
export function sliderNow(now: number): number {
  const s = tower.get();
  return sliderAt(s.tower, (now - s.since) / 1000);
}

/**
 * Drops the sliding macaron at `now`. Ignored when no game is on or the tower
 * has toppled. A toppled tower pays tickets (`award`) for its score once.
 */
export function press(now: number) {
  const s = tower.get();
  if (!s.on || s.tower.over) return;
  const r = drop(s.tower, sliderNow(now));
  tower.set({ tower: r.tower, since: now, perfect: r.perfect });
  if (r.tower.over) award("macaron-tower", towerScore(r.tower));
}
