// Bridge between the app-owned save (`save.contests`, `save.coins`) and the
// Marina Derby UI, NPCs, and fishing session. App mirrors the saved contest
// state and coins here and installs atomic `enter` / `recordCatch` callbacks
// that update `contests` and `coins` in a single save write. No derby XP is
// granted here (see docs/specs/2026-12-19-cozy-loops-design.md).
import type {
  ContestCatchResult,
  ContestsSave,
} from "../../../../game/events/contests.ts";
import { createStore } from "../../shared/store.ts";

/** Empty contest state used before App syncs the save. */
const EMPTY_CONTESTS: ContestsSave = { windows: {}, trophy: false };

/** Store state for the Marina Derby bridge. */
export type DerbyDeskState = {
  contests: ContestsSave;
  coins: number;
  /** Enters `windowId` atomically: charges `DERBY_FEE` and writes `contests`
   * in one save write. Returns true when entry succeeded. */
  enter: ((windowId: string) => boolean) | null;
  /** Records a finished marina trip catch against the active derby window,
   * paying podium + participation coins in the same save write. */
  recordCatch:
    | ((
        startedAt: number,
        finishedAt: number,
        kg: number,
      ) => ContestCatchResult | null)
    | null;
};

/** Live bridge store read by `DerbyPanel`, `Apartment`'s `PotteryShelf`, and
 * `session.ts`. */
export const derbyDesk = createStore<DerbyDeskState>({
  contests: EMPTY_CONTESTS,
  coins: 0,
  enter: null,
  recordCatch: null,
});
