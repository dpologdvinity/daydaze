// The surf client session at Swell Surf Co.: the board's state, the lean held,
// and when a trick last landed, over the pure ride rules in
// `src/game/minigames/surf.ts`. `../SurfShack.tsx` reads it each frame (and
// calls `tick`), and `./SurfPanel.tsx` shows and controls it. A module-level
// store, so there is one ride at a time.
import {
  newRide,
  RIDE,
  step,
  surfScore,
  trick,
  type Surf,
} from "../../../../game/minigames/surf.ts";
import { award } from "../../../ui/state/prizeDesk.ts";
import { createStore } from "../../shared/store.ts";

/** The idle state, also the shape of a ride: whether a ride is on, the board's
 * state, which way she's leaning (held buttons or arrow keys) and the
 * `performance.now()` time a trick last landed (-Infinity before any). */
const OFF: { on: boolean; surf: Surf; lean: -1 | 0 | 1; trickAt: number } = {
  on: false,
  surf: newRide(0),
  lean: 0,
  trickAt: -Infinity,
};

/** The live ride store; `use()` in React, `get()` in frame loops. */
export const surfing = createStore(OFF);

/** Starts a fresh ride with a random seed (which shapes where the pocket
 * drifts), replacing any ride in progress. */
export function start() {
  surfing.set({
    on: true,
    surf: newRide(Math.floor(Math.random() * 1e6)),
    lean: 0,
    trickAt: -Infinity,
  });
}

/** Ends the ride at once and returns to the idle state. No score is awarded
 * (only a ride that ends on its own pays out, in `tick`). */
export function leave() {
  surfing.set(OFF);
}

/** Sets the held lean: -1 left, 0 none, 1 right. */
export const setLean = (lean: -1 | 0 | 1) => surfing.set({ lean });

/** Throws a trick if the board is charged (`trick` decides; nothing happens
 * otherwise). `now` is `performance.now()`, stored as `trickAt` for the audio
 * and visuals. */
export function tryTrick(now: number) {
  const s = surfing.get();
  if (!s.on) return;
  const r = trick(s.surf);
  if (r.landed) surfing.set({ surf: r.surf, trickAt: now });
}

/** Advances the ride `dt` seconds (call once per frame); pays out its score
 * once, on the frame it stops riding (a wipeout still pays what was earned).
 * The panel only shows the score, the whole seconds left, the state, the
 * tricks and two flags, so the store notifies (and the panel re-renders) only
 * when one of those changes; otherwise the live ride is swapped in quietly for
 * the frame loop's `get()`. */
export function tick(dt: number) {
  const s = surfing.get();
  if (!s.on || s.surf.state !== "riding") return;
  const surf = step(s.surf, s.lean, dt);
  if (samePanel(s.surf, surf)) {
    // shortcut: mutates the store's state object in place (no notify), since
    // `set` would wake every subscriber; the next `set` spreads it as usual.
    s.surf = surf;
    return;
  }
  surfing.set({ surf });
  if (surf.state !== "riding") award("surf", surfScore(surf));
}

/** True when two ride states render the same in the panel: same score, whole
 * seconds left, state, trick count, out-of-pocket flag and charged flag. */
export function samePanel(a: Surf, b: Surf): boolean {
  return (
    surfScore(a) === surfScore(b) &&
    Math.ceil(RIDE - a.t) === Math.ceil(RIDE - b.t) &&
    a.state === b.state &&
    a.tricks === b.tricks &&
    a.out > 0 === b.out > 0 &&
    a.charge >= 1 === b.charge >= 1
  );
}
