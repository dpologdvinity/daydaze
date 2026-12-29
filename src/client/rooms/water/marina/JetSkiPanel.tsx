// The jet-ski rental overlay at the Marina: starts the Harbor Run (by setting
// `driving.request`, which `./JetSkiRace.tsx` handles), then shows the race HUD
// and the drive controls from the Speedway.
import { Panel } from "../../../ui/kit/index.ts";
import type { JSX } from "react";
import { driving } from "../../../world/driving.ts";
import { DriveControls } from "../../activities/speedway/DriveControls.tsx";
import { RaceHud, useHud } from "../../activities/speedway/RaceHud.tsx";

/** The jet-ski rental: start a race round the buoys, then the race HUD and
 * the throttle and steering. */
export function JetSkiPanel(): JSX.Element {
  const hud = useHud();
  if (!hud)
    return (
      <Panel
        title="Jet-ski race"
        className="game-panel"
        aria-label="Jet-ski race"
      >
        <p className="game-call">
          Three laps of the Harbor Run, round the buoys past the yachts, against
          five rivals. Throttle, brake and steer with the keys or the pedals.
        </p>
        <button
          type="button"
          className="game-main"
          onClick={() => (driving.request = "race-harbor")}
        >
          Race the Harbor Run
        </button>
      </Panel>
    );
  return (
    <>
      <RaceHud />
      <DriveControls />
    </>
  );
}
