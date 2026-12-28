// The client session for a patrol shift at the precinct: one call at a time,
// four actions, and at the eighth call the prize and the pay slip, the same
// way the order stations end a shift.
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

/** Keep instant patrols at least as far apart as the server shift cooldown. */
const PATROL_BREAK_MS = 10_000;

type State = {
  on: boolean;
  readyAt: number;
  calls: readonly Situation[];
  judged: readonly Judged[];
};

const OFF: State = { on: false, readyAt: 0, calls: [], judged: [] };
const store = createStore<State>(OFF);

/** The shift in progress, shared by the panel (and tests). */
export const patrolSession = {
  store,
  /** Starts a shift of eight calls dealt from `seed`. */
  start(seed: number = Date.now(), now: number = performance.now()) {
    const s = store.get();
    if (s.on || now < s.readyAt) return;
    shiftDesk.set({ slip: null });
    store.set({ on: true, calls: patrolCalls(seed), judged: [] });
  },
  /** Handles the current call; the eighth settles the shift. */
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
  leave: () => store.set({ ...OFF, readyAt: store.get().readyAt }),
};
