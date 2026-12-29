// The museum field notebook: HUD panel (not a 3D scene piece) that shows the
// active trail's next clue and the evidence collected so far, and, inside the
// museum, lets the player start or resume any trail. Trails are rules in
// `src/game/hobbies/museumTrails.ts`; the journal and callbacks come from the
// App. It stays mounted away from the museum while a trail is active, so the
// player can collect notes at each stop's venue.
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

/**
 * @param venue The room the player is in now.
 * @param journal The saved trail journal: the active trail id and how many
 *   stops each trail has completed. Undefined before any trail is started.
 * @param onStart Start or resume a trail by id (museum only).
 * @param onInspect Collect the field note for the active trail's current stop;
 *   the button is enabled only while `venue` is that stop's venue.
 */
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
  // Collapsed to a launcher button; the notebook starts open.
  const [expanded, setExpanded] = useState(true);
  const id = journal?.active;
  const trail = id ? MUSEUM_TRAILS[id] : undefined;
  // Stops already collected on the active trail; also the index of the next stop.
  const count = id ? (journal?.steps[id] ?? 0) : 0;
  // Undefined once the last stop is collected, which hides the clue block.
  const stop = trail?.stops[count];
  useEffect(() => {
    if (venue === "museum" || trail) preloadMuseumSounds();
  }, [venue, trail]);
  // Outside the museum the notebook only appears while a trail is active.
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
