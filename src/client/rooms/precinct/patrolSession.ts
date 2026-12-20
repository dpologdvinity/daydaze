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
} from "../../../game/police/patrol.ts";
import { award } from "../../ui/prizeDesk.ts";
import { clockOut, shiftDesk } from "../../ui/shiftDesk.ts";
import { createStore } from "../shared/store.ts";

type State = {
  on: boolean;
  calls: readonly Situation[];
  judged: readonly Judged[];
};

const OFF: State = { on: false, calls: [], judged: [] };
const store = createStore<State>(OFF);

/** The shift in progress, shared by the panel (and tests). */
export const patrolSession = {
  store,
  /** Starts a shift of eight calls dealt from `seed`. */
  start(seed: number = Date.now()) {
    shiftDesk.set({ slip: null });
    store.set({ on: true, calls: patrolCalls(seed), judged: [] });
  },
  /** Handles the current call; the eighth settles the shift. */
  act(action: Action) {
    const s = store.get();
    const call = s.calls[s.judged.length];
    if (!s.on || !call) return;
    const judged = [...s.judged, judge(call, action)];
    store.set({ judged });
    if (judged.length < s.calls.length) return;
    const r = shiftResult(judged);
    award("patrol", prizeScore(r));
    clockOut("patrol", r);
  },
  leave: () => store.set(OFF),
};
