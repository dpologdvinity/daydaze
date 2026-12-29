// The client session for a patrol shift at the precinct: one call at a time,
// four actions, and at the eighth call the prize and the pay slip, the same
// way the order stations end a shift (see `../../shared/orderSession.ts`). The
// pure rules (calls, judging, scoring) are in `src/game/police/patrol.ts`.
import {
  judge,
  patrolCalls,
  prizeScore,
  shiftResult,
  type Action,
  type Judged,
  type Situation,
} from "../../../../game/police/patrol.ts";
import { award } from "../../../ui/state/prizeDesk.ts";
import { clockOut, shiftDesk } from "../../../ui/state/shiftDesk.ts";
import { createStore } from "../../shared/store.ts";

/** Keep instant patrols at least as far apart as the server shift cooldown
 * (`SHIFT_GAP_MS`, 10 s, in server/src/progressCore.ts), in milliseconds. */
const PATROL_BREAK_MS = 10_000;

type State = {
  /** A shift is on (until the player leaves after it ends). */
  on: boolean;
  /** `performance.now()` time before which no new shift may start. */
  readyAt: number;
  /** This shift's calls, in order. */
  calls: readonly Situation[];
  /** How each call so far was handled: the next call is `calls[judged.length]`. */
  judged: readonly Judged[];
};

const OFF: State = { on: false, readyAt: 0, calls: [], judged: [] };
const store = createStore<State>(OFF);

/** The shift in progress, shared by the panel (and tests). */
export const patrolSession = {
  store,
  /** Starts a shift of eight calls dealt from `seed` (default: the clock).
   * Does nothing while a shift is on or the break after the last one runs. */
  start(seed: number = Date.now(), now: number = performance.now()) {
    const s = store.get();
    if (s.on || now < s.readyAt) return;
    shiftDesk.set({ slip: null });
    store.set({ on: true, calls: patrolCalls(seed), judged: [] });
  },
  /** Handles the current call; the eighth settles the shift: awards the prize
   * and clocks out (the pay slip shows in the shift desk), then starts the
   * break. Ignored when no shift is on or every call has been handled. */
  act(action: Action, now: number = performance.now()) {
    const s = store.get();
    const call = s.calls[s.judged.length];
    if (!s.on || !call) return;
    const judged = [...s.judged, judge(call, action)];
    store.set({ judged });
    if (judged.length < s.calls.length) return;
    store.set({ readyAt: now + PATROL_BREAK_MS });
    const r = shiftResult(judged);
    award("patrol", prizeScore(r));
    clockOut("patrol", r);
  },
  /** Back to idle (also abandons a shift unpaid), keeping the break timer. */
  leave: () => store.set({ ...OFF, readyAt: store.get().readyAt }),
};
