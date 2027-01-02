// The urban legend spread of the existing clue notebook, available on city
// streets. It explains each recurring window and displays permanent evidence.
import { useState } from "react";
import {
  LEGENDS,
  LEGEND_IDS,
  activeLegend,
  type LegendJournal,
} from "../../../game/hobbies/urbanLegends.ts";
import { ROOMS } from "../../../game/rooms.ts";
import { Button } from "../../ui/kit/index.ts";
import { requestCityMap } from "../../ui/state/cityMapRequest.ts";
import { useCityHour, useCityWeather } from "../weather/daylight.ts";
import { urbanLegendDesk, type LegendOutcome } from "./urbanLegendDesk.ts";

export function UrbanLegendSection({
  journal,
  onQuiet,
}: {
  journal: LegendJournal | undefined;
  onQuiet: (quiet: boolean) => void;
}) {
  const { near, take } = urbanLegendDesk.use();
  const hour = useCityHour();
  const { rain } = useCityWeather();
  const [feedback, setFeedback] = useState<LegendOutcome | null>(null);
  return (
    <section className="urban-legend-journal" aria-label="Urban legends">
      <h3>Urban legends</h3>
      <label>
        <input
          type="checkbox"
          checked={journal?.quiet ?? false}
          onChange={(e) => onQuiet(e.target.checked)}
        />
        Calm sightings (no apparitions)
      </label>
      <Button onClick={requestCityMap}>Find a landmark</Button>
      {LEGEND_IDS.map((id) => {
        const legend = LEGENDS[id];
        const stage = journal?.steps[id];
        const active = activeLegend(id, { hour, rain });
        return (
          <section key={id} aria-label={legend.title}>
            <strong>{legend.title}</strong>
            <p>
              {ROOMS[legend.landmark].name} · {legend.window}
            </p>
            {stage === 2 ? (
              <p role="status">Evidence: {legend.souvenir}</p>
            ) : (
              <>
                <p>
                  {stage
                    ? legend.hint
                    : "Look for the small gold rumor stand on the nearby sidewalk."}
                </p>
                <small>
                  {stage
                    ? active
                      ? "Sighting active"
                      : "No confirmed sighting now"
                    : "Rumor available anytime"}
                </small>
                <Button
                  disabled={near !== id || !take}
                  onClick={take ? () => setFeedback(take(id)) : undefined}
                >
                  {stage ? "Investigate sighting" : "Read rumor"}
                </Button>
              </>
            )}
          </section>
        );
      })}
      {feedback && (
        <p role="status">
          {feedback === "miss"
            ? "Nothing unusual this time. Return during the next window."
            : feedback === "recorded"
              ? "Evidence updated in your journal."
              : "Approach the marker on foot."}
        </p>
      )}
    </section>
  );
}
