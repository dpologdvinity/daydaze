// The museum field notebook shows the next clue and collected evidence.
import { useState } from "react";
import "./trailPanel.css";
import { Panel } from "../../ui/kit/index.ts";
import {
  MUSEUM_TRAILS,
  TRAIL_IDS,
  type TrailId,
  type TrailJournal,
} from "../../../game/museumTrails.ts";
import type { RoomId } from "../../../game/rooms.ts";
import { ROOMS } from "../../../game/rooms.ts";

export function TrailPanel({
  venue,
  journal,
  onStart,
  onInspect,
}: {
  venue: RoomId;
  journal?: TrailJournal | undefined;
  onStart: (id: TrailId) => void;
  onInspect: () => void;
}) {
  const [expanded, setExpanded] = useState(true);
  const id = journal?.active;
  const trail = id ? MUSEUM_TRAILS[id] : undefined;
  const count = id ? (journal?.steps[id] ?? 0) : 0;
  const stop = trail?.stops[count];
  if (venue !== "museum" && !trail) return null;
  if (!expanded)
    return (
      <button
        className="trail-launcher"
        type="button"
        onClick={() => setExpanded(true)}
      >
        Open field notebook
      </button>
    );
  return (
    <Panel
      title="Museum field trails"
      className="trail-notebook"
      aria-label="Museum field trails"
    >
      <button type="button" onClick={() => setExpanded(false)}>
        Hide field notebook
      </button>
      {trail && stop && (
        <>
          <strong>
            {trail.title} · {count}/{trail.stops.length}
          </strong>
          <p>{stop.clue}</p>
          <small>Destination: {ROOMS[stop.venue].name}</small>
          <button
            type="button"
            disabled={venue !== stop.venue}
            onClick={onInspect}
          >
            Collect field note
          </button>
          <ol>
            {trail.stops.slice(0, count).map((entry) => (
              <li key={entry.venue}>{entry.evidence}</li>
            ))}
          </ol>
        </>
      )}
      {venue === "museum" &&
        TRAIL_IDS.map((key) => {
          const route = MUSEUM_TRAILS[key];
          const finished = journal?.steps[key] === route.stops.length;
          return (
            <div key={key}>
              {finished ? (
                <section>
                  <p role="status">{route.exhibit} · Exhibit complete</p>
                  <ol>
                    {route.stops.map((entry) => (
                      <li key={entry.venue}>{entry.evidence}</li>
                    ))}
                  </ol>
                </section>
              ) : (
                <button
                  type="button"
                  disabled={key === id}
                  onClick={() => onStart(key)}
                >
                  {journal?.steps[key] ? "Resume" : "Start"} {route.title}
                </button>
              )}
            </div>
          );
        })}
    </Panel>
  );
}
