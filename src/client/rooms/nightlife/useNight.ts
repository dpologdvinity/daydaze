// The annual gala or weekly night on in a room right now, for whatever in the room cares
// (its decor, its camera). Worked out as the room is drawn, so a new room
// never shows the last room's night, and re-checked every half minute so a
// night starting while you are there shows up. Used by NightDecor.tsx and
// the camera and RoomAudio; annual dates and weekly nights use separate clocks.

import { useEffect, useState } from "react";
import {
  stageNight,
  type StageNight,
} from "../../../game/events/festivals/stageNight.ts";
import { activeTier } from "../../../game/core/age.ts";
import { useCityDateSnapshot } from "../../city/weather/season.ts";
import type { RoomId } from "../../../game/rooms.ts";
import { nightClock, onNightSkip } from "../../city/events/eventClocks.ts";

/** The night on in `room` right now, or null. */
export function useNight(room: RoomId): StageNight | null {
  // the tick only makes the caller draw again, which reads the clock again
  const [, setTick] = useState(0);
  useEffect(() => {
    const tick = () => setTick((t) => t + 1);
    const id = window.setInterval(tick, 30_000);
    // a dev panel skip shows at once rather than at the next half minute
    const stop = onNightSkip(tick);
    return () => {
      window.clearInterval(id);
      stop();
    };
  }, []);
  const date = useCityDateSnapshot();
  return stageNight(room, nightClock(), date.nowMs, activeTier());
}
