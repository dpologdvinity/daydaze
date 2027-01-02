// The first session's "night out" guide (src/game/firstNight.ts): a small,
// dismissible card that points a new player at the path they picked (Street,
// Fame or Hustle), gets them to the venue through the normal map travel and
// door, and on arrival names the button and controls. When the path's prize
// pays, a "what next" card offers another short activity, exploring, or (only
// when online) the friends list. It pays nothing itself: the ordinary prize
// card is the reward. `App.tsx` mounts it; `menus/Onboarding.tsx` reuses
// `NightChoices` for the first pick. Styles: `.night-*` in `../styles/panels.css`.

import { useEffect, useRef, useState } from "react";
import {
  NIGHT_PATHS,
  pathFor,
  type FirstNight as FirstNightState,
  type NightPath,
} from "../../../game/firstNight.ts";
import type { RoomId } from "../../../game/core/roomTypes.ts";
import type { Ladder } from "../../../game/progression/progression.ts";
import { Button, Panel } from "../kit/index.ts";
import { requestCityMap } from "../state/cityMapRequest.ts";

/** The three paths as buttons; `current` is marked pressed. */
export function NightChoices({
  current,
  onPick,
}: {
  current: Ladder | null;
  onPick: (ladder: Ladder) => void;
}) {
  return (
    <div className="night-choices" role="group" aria-label="Pick a night out">
      {NIGHT_PATHS.map((p) => (
        <Button
          key={p.ladder}
          type="button"
          variant={current === p.ladder ? "primary" : "secondary"}
          aria-pressed={current === p.ladder}
          onClick={() => onPick(p.ladder)}
        >
          <strong>{p.title}</strong>
          <span>{p.blurb}</span>
        </Button>
      ))}
    </div>
  );
}

/** The guide for the chosen path, then the "what next" card once it pays. */
export function FirstNight({
  night,
  room,
  online,
  onPick,
  onGo,
  onFriends,
}: {
  night: FirstNightState | undefined;
  room: RoomId;
  /** Whether a multiplayer session is genuinely available. */
  online: boolean;
  /** Choose, switch to or (null) dismiss a path. */
  onPick: (ladder: Ladder | null) => void;
  /** Travel to a path's venue door (the map's own travel). */
  onGo: (path: NightPath) => void;
  onFriends: () => void;
}) {
  // The "what next" card shows only when the night finishes during this
  // session, so a reload after finishing never brings it back.
  const wasDone = useRef(night?.done ?? true);
  const [next, setNext] = useState(false);
  useEffect(() => {
    if (night?.done && !wasDone.current) setNext(true);
    wasDone.current = night?.done ?? true;
  }, [night?.done]);

  if (next && night?.done) {
    const others = NIGHT_PATHS.filter((p) => p.ladder !== night.path);
    return (
      <Panel
        title="That's a night out"
        className="onboarding night-card"
        role="region"
        aria-label="What next"
        onClose={() => setNext(false)}
        closeLabel="Close what next"
      >
        <p>Nice one. Pick what to do next, or keep exploring.</p>
        <div className="night-choices">
          {others.map((p) => (
            <Button
              key={p.ladder}
              type="button"
              onClick={() => {
                setNext(false);
                onGo(p);
              }}
            >
              <strong>{p.title}</strong>
              <span>{p.blurb}</span>
            </Button>
          ))}
          {online && (
            <Button
              type="button"
              onClick={() => {
                setNext(false);
                onFriends();
              }}
            >
              <strong>Meet people</strong>
              <span>See friends and who is around.</span>
            </Button>
          )}
        </div>
        <div className="onboarding-actions">
          <Button type="button" onClick={() => setNext(false)}>
            Keep exploring
          </Button>
        </div>
      </Panel>
    );
  }

  const path = night && !night.done ? pathFor(night.path) : undefined;
  if (!path) return null;
  const arrived = room === path.room;
  return (
    <Panel
      title="Tonight"
      className="onboarding night-card"
      role="region"
      aria-label="Tonight's plan"
      onClose={() => onPick(null)}
      closeLabel="Hide tonight's plan"
    >
      <h3>{path.title}</h3>
      {arrived ? (
        <p>
          Tap <strong>{path.action}</strong>. {path.controls}
        </p>
      ) : (
        <>
          <p>{path.blurb} A short walk from downtown.</p>
          <div className="onboarding-actions">
            <Button
              type="button"
              variant="primary"
              className="onboarding-next"
              onClick={() => onGo(path)}
            >
              Take me there
            </Button>
            {room === "city" && (
              <Button type="button" onClick={requestCityMap}>
                City map
              </Button>
            )}
          </div>
        </>
      )}
      <p className="onboarding-note">Or try another:</p>
      <NightChoices current={path.ladder} onPick={onPick} />
    </Panel>
  );
}
