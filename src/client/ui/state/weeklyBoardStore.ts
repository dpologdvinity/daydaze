// Shared state for the weekly boards panel: the selected board key and a
// version counter bumped whenever a score lands on the server so an open
// board refreshes automatically. Read by `../panels/WeeklyBoards.tsx`; written
// by `../panels/PrizeCard.tsx` (`openWeeklyBoard`) and the score upload code in
// `../../net/progress.ts` and `../../net/cloudSave.ts` (`notifyScoreLanded`).

import type { PrizeGame } from "../../../game/economy/prizes.ts";
import { createStore } from "../../rooms/shared/store.ts";
import { openMenu } from "../menus/GameMenu.tsx";

/** `key` is `ladder:<ladder>` or `game:<game>` (see boardChoice in src/net/client/progressSync.ts). */
export const weeklyBoard = createStore({
  key: "ladder:street",
  version: 0,
});

/** Opens the game menu directly to a minigame's weekly board. */
export function openWeeklyBoard(game: PrizeGame): void {
  weeklyBoard.set({ key: `game:${game}` });
  openMenu();
}

/** Bumps the board version so an open WeeklyBoards panel reloads. */
export function notifyScoreLanded(): void {
  weeklyBoard.set({ version: weeklyBoard.get().version + 1 });
}
