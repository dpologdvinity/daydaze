// The museum guide overlay: lists the exhibits and steps the tour between
// them, with the keyboard or the buttons.
import { Panel } from "../../../ui/kit/index.ts";
import { useEffect, type JSX } from "react";
import { EXHIBITS } from "../../../../game/venues/outdoors/museum.ts";
import { useEndOnUnmount } from "../../shared/useNow.ts";
import { playMuseumCue, preloadMuseumSounds } from "./museumAudio.ts";
import { ONLINE } from "../../../net/session.ts";
import { openMuseumRelay } from "../../../net/museumRelay.ts";
import { look, tour } from "./tour.ts";

// Module-level so its identity is stable for `useEndOnUnmount`.
const endTour = () => look(null);

/** The museum guide: pick an exhibit to go and read its plaque. */
export function ExhibitsPanel(): JSX.Element {
  const { focus } = tour.use();
  // leaving the museum closes the panel, which ends the tour quietly
  useEndOnUnmount(endTour);
  useEffect(() => preloadMuseumSounds(), []);
  useEffect(() => {
    // Escape only matters while an exhibit is framed; the list view has none.
    if (focus === null) return;
    const key = (e: KeyboardEvent) => {
      if (e.code === "Escape") {
        playMuseumCue("close");
        look(null);
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [focus]);
  const exhibit = focus === null ? null : EXHIBITS[focus];
  return (
    <Panel
      title="Exhibits"
      className="game-panel museum-panel"
      aria-label="Exhibits"
    >
      {ONLINE && focus === null && (
        <button type="button" onClick={() => openMuseumRelay()}>
          Museum Relay
        </button>
      )}
      {exhibit && focus !== null ? (
        <>
          <p className="game-call">
            <strong>{exhibit.title}</strong>
          </p>
          <p className="museum-plaque" role="status">
            {exhibit.plaque}
          </p>
          <div className="museum-nav">
            <button
              type="button"
              onClick={() => {
                playMuseumCue("step");
                // wraps from the first exhibit back to the last
                look((focus + EXHIBITS.length - 1) % EXHIBITS.length);
              }}
            >
              Previous
            </button>
            <button
              type="button"
              onClick={() => {
                playMuseumCue("step");
                look((focus + 1) % EXHIBITS.length);
              }}
            >
              Next
            </button>
          </div>
          <button
            type="button"
            className="game-leave"
            onClick={() => {
              playMuseumCue("close");
              look(null);
            }}
          >
            Back to the hall
          </button>
        </>
      ) : (
        <>
          <p className="game-call">
            Eight exhibits on Filipino life and craft.
          </p>
          <ul className="museum-list">
            {EXHIBITS.map((e, i) => (
              <li key={e.kind}>
                <button
                  type="button"
                  onClick={() => {
                    playMuseumCue("plaque");
                    look(i);
                  }}
                >
                  {e.title}
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </Panel>
  );
}
