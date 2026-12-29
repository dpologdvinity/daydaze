// Where a finished paid shift (game/economy/shifts.ts) hands in its result. The app
// pays it into the save (`App.tsx`) and posts the slip, which the order panel
// shows (`../../rooms/shared/OrderPanel.tsx`).
import type { Job, ShiftResult } from "../../../game/economy/shifts.ts";
import { createStore } from "../../rooms/shared/store.ts";

/** A paid shift's receipt, shown by the panel of the station that earned it. */
export type PaySlip = {
  /** The job that earned it: a panel shows only its own station's slip. */
  job: Job;
  /** Coins paid, promotion bonus included. */
  coins: number;
  /** XP added to the job's ladder. */
  xp: number;
  /** Pay modifiers the shift earned: a clean shift, a slow one, or a night shift. */
  clean: boolean;
  slow: boolean;
  night: boolean;
  /** "Kitchen · Sous chef" when this shift earned a promotion, else null. */
  promotion: string | null;
  /** The promotion's bonus coins, already inside `coins`. */
  bonus: number;
};

/** Finished shifts waiting to be paid (`pending`) and the last paid slip. */
export const shiftDesk = createStore<{
  pending: { job: Job; result: ShiftResult } | null;
  /** The last shift's pay; null until one is paid, and while a shift runs. */
  slip: PaySlip | null;
}>({ pending: null, slip: null });

/** Hands a finished shift in for pay. */
export function clockOut(job: Job, result: ShiftResult) {
  shiftDesk.set({ pending: { job, result } });
}
