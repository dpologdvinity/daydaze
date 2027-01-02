// Shared client discovery snapshot for the map, calendar, news and phone.
import { useMemo } from "react";
import { contentTier } from "../../../game/core/age.ts";
import {
  festivalSchedule,
  festivalPreviewSchedule,
} from "../../../game/events/festivals/schedule.ts";
import { ADULT_OK } from "../../adult.ts";
import { useCityDateSnapshot } from "../weather/season.ts";

export function useFestivalDiscovery() {
  const snapshot = useCityDateSnapshot();
  const tier = contentTier(ADULT_OK);
  const rows = useMemo(
    () =>
      snapshot.source === "live"
        ? festivalSchedule(snapshot.nowMs, tier)
        : festivalPreviewSchedule(
            snapshot.nowMs,
            tier,
            import.meta.env?.DEV === true,
          ),
    [snapshot.nowMs, snapshot.source, tier],
  );
  return { rows, source: snapshot.source, tier };
}
