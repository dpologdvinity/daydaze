// The popup for a cook-off challenge from another player; accepting sends you
// to the match at Kamayan Hall.
import { useServiceStatus } from "../city/weather/daylight.ts";
import { Panel } from "../ui/kit/index.ts";
import type { JSX } from "react";
import { answerCook, cookOff, endCookOff } from "./cookOff.ts";

/** A cook-off invite, wherever you are; the match itself is cooked at
 * Kamayan Hall (`rooms/shops/food/CookOffPanel.tsx`). Shows, in order: an
 * incoming challenge (Cook is disabled while the hall is closed), the wait
 * for the friend you challenged, or the last status note with a way out of a
 * running match. Nothing renders when the store is idle. */
export function CookOffInvite(): JSX.Element | null {
  const s = cookOff.use();
  const closed = useServiceStatus(s.invite ? "kamayan-hall" : null);
  if (s.invite)
    return (
      <Panel
        title="Cook-off invite"
        className="game-panel"
        aria-label="Cook-off invite"
      >
        <p className="game-call">
          {s.invite.name} challenges you to a cook-off at Kamayan Hall.
        </p>
        {closed && <p role="status">{closed}</p>}
        <div className="game-row">
          <button
            type="button"
            className="game-main"
            disabled={!!closed}
            onClick={() => answerCook(true)}
          >
            Cook
          </button>
          <button type="button" onClick={() => answerCook(false)}>
            Not now
          </button>
        </div>
      </Panel>
    );
  if (s.asked)
    return (
      <Panel
        title="Cook-off invite"
        className="game-panel"
        aria-label="Cook-off invite"
      >
        <p className="game-call" role="status">
          Waiting for {s.asked.name} to answer…
        </p>
        <button type="button" onClick={endCookOff}>
          Never mind
        </button>
      </Panel>
    );
  return s.note ? (
    <div>
      <p className="notice" role="status">
        {s.note}
      </p>
      {s.match && (
        <button type="button" onClick={endCookOff}>
          Leave cook-off
        </button>
      )}
    </div>
  ) : null;
}
