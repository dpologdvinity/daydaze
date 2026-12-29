// The daily streak's store: whether the panel is open and the milestone to
// celebrate. The HUD counter, panel and celebration are `../panels/StreakPanel.tsx`,
// loaded on demand. Rules live in src/game/economy/streak.ts; the
// celebration's motion stops under prefers-reduced-motion (styles/motion.css).

import type { StreakReward } from "../../../game/economy/streak.ts";
import { createStore } from "../../rooms/shared/store.ts";

interface StreakDesk {
  /** The streak panel is showing. */
  open: boolean;
  /** The milestone being celebrated, if any. */
  celebrate: StreakReward | null;
  /** The freeze saved the streak on this check-in. */
  froze: boolean;
}

/** Whether the panel is open, and the news from the latest check-in. */
export const streakDesk = createStore<StreakDesk>({
  open: false,
  celebrate: null,
  froze: false,
});

/** Opens the streak panel (called from the menu and the HUD counter). */
export const openStreak = () => streakDesk.set({ open: true });

/** Posts a check-in's news: the milestone to celebrate, and a saved streak. */
export function postCheckIn(reward: StreakReward | undefined, froze: boolean) {
  streakDesk.set({ celebrate: reward ?? null, froze });
}
