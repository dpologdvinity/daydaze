// The client session for an order station's shift: one ticket at a time, a
// timer on each for the tip, and a prize at the end. The pure rules (tickets,
// pouring, scoring, tips) are in `src/game/economy/orders.ts`; the panel that
// drives a session is `OrderPanel.tsx`. A session is created once per station
// (module level) and read through its `store`.
import type { ServiceId } from "../../../game/city/crowd/schedules.ts";
import { serviceIsOpen } from "../../city/weather/daylight.ts";
import {
  dump,
  newShift,
  pour,
  score,
  serve,
  shiftOver,
  ticket,
  type Shift,
  type Station,
} from "../../../game/economy/orders.ts";
import type { PrizeGame } from "../../../game/economy/prizes.ts";
import { isJob } from "../../../game/economy/shifts.ts";
import { award } from "../../ui/state/prizeDesk.ts";
import { clockOut, shiftDesk } from "../../ui/state/shiftDesk.ts";
import { createStore } from "./store.ts";

/** Optional lifecycle hooks (for example, station sound cues), called after
 * the state has changed. */
export type OrderEvents = {
  onStart?: () => void;
  onAdd?: (ingredientId: string) => void;
  onEmpty?: () => void;
  /** An order was handed over: whether it was right, and whether it ended the shift. */
  onServe?: (result: { right: boolean; over: boolean }) => void;
  onLeave?: () => void;
};

/** A shift at an order station (the espresso bar, the boba bar): tickets one
 * at a time, the clock on each for the tip, a prize at the end (and, at a
 * workplace, a wage). `service` is the shop whose opening hours gate a shift
 * (null for always open); outside them `start` does nothing unless
 * `admitted(seed)` allows that seed (a contest that runs after hours). `prize`
 * is both the prize game the score is awarded to and, for a job, the wage
 * to clock out as. */
export function createOrderSession(
  station: Station,
  prize: PrizeGame,
  service: ServiceId | null = null,
  admitted: (seed: number) => boolean = () => false,
  events?: OrderEvents,
) {
  const OFF: {
    on: boolean;
    shift: Shift;
    /** performance.now() the current ticket came in. */
    since: number;
    last: { name: string; right: boolean; tip: number } | null;
  } = {
    on: false,
    shift: newShift(0),
    since: 0,
    last: null,
  };
  const store = createStore(OFF);
  const update = (shift: Shift) => store.set({ ...store.get(), shift });
  return {
    station,
    service,
    /** The job a finished shift here is paid as; null for a contest. */
    job: isJob(prize) ? prize : null,
    store,
    /** Begins a shift at `now` (a `performance.now()` time). A shared `seed`
     * gives two cooks the same tickets (the cook-off). Does nothing when the
     * shop is closed and the seed is not admitted. */
    start(now: number, seed = Math.floor(Math.random() * 1e6)) {
      if (service && !serviceIsOpen(service) && !admitted(seed)) return;
      shiftDesk.set({ slip: null });
      store.set({
        on: true,
        shift: newShift(seed),
        since: now,
        last: null,
      });
      events?.onStart?.();
    },
    /** Walks away: back to the idle state, unscored and unpaid. */
    leave: () => {
      store.set(OFF);
      events?.onLeave?.();
    },
    add: (what: string) => {
      const before = store.get().shift;
      const next = pour(station, before, what);
      update(next);
      if (next !== before) events?.onAdd?.(what);
    },
    empty: () => {
      update(dump(store.get().shift));
      events?.onEmpty?.();
    },
    /** Serves the current cup: scores it against the ticket (a right cup earns
     * a tip that shrinks with the seconds since the ticket came in). The last ticket ends
     * the shift: the prize is awarded and, for a job, the shift is clocked out
     * (the pay slip then shows in `shiftDesk`). Ignored when no shift is on. */
    handOver(now: number) {
      const s = store.get();
      if (!s.on || shiftOver(s.shift)) return;
      const name = ticket(station, s.shift.seed, s.shift.served).name;
      const r = serve(station, s.shift, (now - s.since) / 1000);
      const over = shiftOver(r.shift);
      store.set({ ...s, shift: r.shift, since: now, last: { name, ...r } });
      events?.onServe?.({ right: r.right, over });
      if (!over) return;
      award(prize, score(r.shift));
      if (isJob(prize))
        clockOut(prize, { right: r.shift.right, tips: r.shift.tips });
    },
  };
}

export type OrderSession = ReturnType<typeof createOrderSession>;
