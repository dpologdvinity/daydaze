// Opening the game on a new day counts toward the daily streak (and again if
// the tab stays open past midnight): the record grows, a milestone pays coins,
// Street XP and, at day 30, an outfit, and the celebration is posted. Loaded on demand by
// App.tsx so the streak rules stay out of the first download.

import type { MutableRefObject } from "react";
import { clockSynced, wallSeconds } from "../game/core/clock.ts";
import { dayOf } from "../game/economy/challenges.ts";
import type { SaveV1 } from "../game/save.ts";
import { applyCheckIn } from "../game/progression/streakReward.ts";
import { checkInGuarded } from "../game/economy/streak.ts";
import { postCheckIn } from "./ui/hud/Streak.tsx";

let lastVerifiedDay: number | null = null;

/** Resets the in-session verified day (tests). */
export function resetStreakClock(): void {
  lastVerifiedDay = null;
}

/** Counts today for the streak; a no-op when today is already counted or
 * when an unsynced device clock jumps forward by more than one day. */
export function countToday(
  latest: MutableRefObject<SaveV1>,
  setSave: (update: (s: SaveV1) => SaveV1) => void,
) {
  const synced = clockSynced();
  const day = dayOf(synced ? wallSeconds() * 1000 : Date.now());
  const r = checkInGuarded(latest.current.streak, day, {
    synced,
    lastVerifiedDay,
  });
  if (!r.fresh) {
    if (synced) lastVerifiedDay = day;
    else if (lastVerifiedDay === null && latest.current.streak.last > 0)
      lastVerifiedDay = latest.current.streak.last;
    return;
  }
  lastVerifiedDay = r.save.last;
  // the next check in this tab sees the new record even before a render
  latest.current = { ...latest.current, streak: r.save };
  setSave((s) => applyCheckIn(s, day));
  postCheckIn(r.reward, r.froze);
}
