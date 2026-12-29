// Skyline Driving Range's panel, part of `activities/range`: a bucket of ten
// balls, each set on a power meter and then struck on a timing meter; balls
// that land on the greens score. It renders the overlay for the state in
// `./session.ts` (rules: src/game/venues/outdoors/golfRange.ts) and is
// mounted over the canvas by `../DrivingRange.tsx`.

import { Panel } from "../../../ui/kit/index.ts";
import type { JSX } from "react";
import {
  BALLS,
  bucketScore,
} from "../../../../game/venues/outdoors/golfRange.ts";
import { useNow, usePressKeys } from "../../shared/useNow.ts";
import { leave, powerAt, press, range, start, strikeAt } from "./session.ts";

/** The main button's label per phase (`off` shows its own start button). */
const ACTION: Record<string, string> = {
  power: "Backswing",
  strike: "Swing!",
  flying: "…",
  over: "Another bucket",
};

/**
 * The range overlay: a start button while idle; then the score, the last
 * shot's distance in meters (range-space downrange) with its points, the
 * power and strike meters, one action button, and a leave button. Space or
 * Enter press the action, Escape leaves (`usePressKeys`). The meters tick
 * every animation frame only in the two phases that sweep one.
 */
export function RangePanel(): JSX.Element {
  const s = range.use();
  const playing = s.phase !== "off";
  const now = useNow(s.phase === "power" || s.phase === "strike");
  usePressKeys(playing, press, leave);
  if (!playing)
    return (
      <Panel
        title="Driving range"
        className="game-panel"
        aria-label="Driving range"
      >
        <p className="game-call">
          Ten balls. Land them on the greens for points.
        </p>
        <button
          type="button"
          className="game-main"
          onClick={() => start(performance.now())}
        >
          Get a bucket
        </button>
      </Panel>
    );
  const last = s.bucket.shots[s.bucket.shots.length - 1];
  return (
    <Panel
      title="Driving range"
      className="game-panel"
      aria-label="Driving range"
    >
      <p className="game-score" aria-label="Score">
        <span>{bucketScore(s.bucket)} pts</span>
        <span>
          {Math.min(
            s.bucket.shots.length + (s.phase === "over" ? 0 : 1),
            BALLS,
          )}
          /{BALLS}
        </span>
      </p>
      <p className="game-call" role="status">
        {s.phase === "over"
          ? `Bucket done: ${bucketScore(s.bucket)}`
          : s.phase === "flying" || !last
            ? ""
            : `${Math.round(last.rest[1])} m${last.points ? ` · +${last.points}` : ""}`}
      </p>
      <label className="game-meter">
        Power
        <meter
          min={0}
          max={1}
          value={s.phase === "power" ? powerAt(now, s.since) : s.power}
        />
      </label>
      <label className="game-meter">
        Strike
        <meter
          min={-1}
          max={1}
          low={-0.25}
          high={0.25}
          optimum={0}
          value={s.phase === "strike" ? strikeAt(now, s.since) : 0}
        />
      </label>
      <button
        type="button"
        className="game-main"
        disabled={s.phase === "flying"}
        onClick={() => press(performance.now())}
      >
        {ACTION[s.phase]}
      </button>
      <button type="button" className="game-leave" onClick={leave}>
        Leave the bay
      </button>
    </Panel>
  );
}
