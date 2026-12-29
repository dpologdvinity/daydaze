// The museum field notebook shows the next clue and collected evidence.
import { useEffect, useState } from "react";
import "./trailPanel.css";
import { Button, Panel } from "../../../ui/kit/index.ts";
import {
  MUSEUM_TRAILS,
  TRAIL_IDS,
  type TrailId,
  type TrailJournal,
} from "../../../../game/hobbies/museumTrails.ts";
import type { RoomId } from "../../../../game/rooms.ts";
import { ROOMS } from "../../../../game/rooms.ts";
import { playMuseumCue, preloadMuseumSounds } from "./museumAudio.ts";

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
  useEffect(() => {
    if (venue === "museum" || trail) preloadMuseumSounds();
  }, [venue, trail]);
  if (venue !== "museum" && !trail) return null;
  if (!expanded)
    return (
      <Button
        className="trail-launcher"
        onClick={() => {
          playMuseumCue("notebook-open");
          setExpanded(true);
        }}
      >
        Open field notebook
      </Button>
    );
  return (
    <Panel
      title="Museum field trails"
      className="trail-notebook"
      aria-label="Museum field trails"
    >
      <Button
        onClick={() => {
          playMuseumCue("notebook-close");
          setExpanded(false);
        }}
      >
        Hide field notebook
      </Button>
      {trail && stop && (
        <>
          <strong>
            {trail.title} · {count}/{trail.stops.length}
          </strong>
          <p>{stop.clue}</p>
          <small>Destination: {ROOMS[stop.venue].name}</small>
          <Button
            disabled={venue !== stop.venue}
            onClick={() => {
              playMuseumCue("note-collect");
              onInspect();
            }}
          >
            Collect field note
          </Button>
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
                <Button
                  disabled={key === id}
                  onClick={() => {
                    playMuseumCue("trail-start");
                    onStart(key);
                  }}
                >
                  {journal?.steps[key] ? "Resume" : "Start"} {route.title}
                </Button>
              )}
            </div>
          );
        })}
    </Panel>
  );
}
