// The tennis panel at the Courtside Club: seven points against the pro, one
// swing button timed to the incoming ball. Match state lives in ./session.ts.
// The ball meter is scaled to the serve's 1.5 s flight; later shots in a rally
// are quicker (`ballSeconds`), so on those it starts part-full.

import { Panel } from "../../../ui/kit/index.ts";
import type { JSX } from "react";
import { POINTS, pointsWon } from "../../../../game/minigames/tennis.ts";
import { useNow, usePressKeys } from "../../shared/useNow.ts";
import { leave, press, start, tennis } from "./session.ts";

/** The call line for a point that was not lost (a lost one says too early or too late). */
const CALL = {
  winner: "Winner!",
  rally: "Nice return",
  lost: "Point to the pro",
} as const;

/** Seven points against the pro: swing as the ball reaches you. */
export function TennisPanel(): JSX.Element {
  const s = tennis.use();
  const playing = s.phase !== "off";
  const now = useNow(s.phase === "incoming");
  usePressKeys(playing, (t) => press(t), leave);
  if (!playing)
    return (
      <Panel title="Tennis" className="game-panel" aria-label="Tennis">
        <p className="game-call">
          Seven points against the club pro. Swing as the ball reaches you.
        </p>
        <button
          type="button"
          className="game-main"
          onClick={() => start(performance.now())}
        >
          Play a match
        </button>
      </Panel>
    );
  // `lost` counts every point played that you did not win
  const won = pointsWon(s.match);
  const lost = s.match.points.length - won;
  // 0 as the ball is struck, 1 when it reaches you (1.5 s is the serve's flight)
  const coming =
    s.phase === "incoming"
      ? Math.max(0, Math.min(1, 1 - (s.arrives - now) / 1500))
      : 0;
  return (
    <Panel title="Tennis" className="game-panel" aria-label="Tennis">
      <p className="game-score" aria-label="Score">
        <span>
          You {won} · Pro {lost}
        </span>
        <span>
          {Math.min(s.match.points.length + 1, POINTS)}/{POINTS}
        </span>
      </p>
      <p className="game-call" role="status">
        {s.phase === "over"
          ? `Match done: ${won} of ${POINTS}`
          : s.last
            ? s.last.outcome === "lost"
              ? s.last.swing === "early"
                ? "Too early!"
                : "Too late!"
              : CALL[s.last.outcome]
            : ""}
      </p>
      <label className="game-meter">
        Ball
        <meter min={0} max={1} high={0.9} optimum={1} value={coming} />
      </label>
      <button
        type="button"
        className="game-main"
        disabled={s.phase !== "incoming" && s.phase !== "over"}
        onClick={() => press(performance.now(), s.phase)}
      >
        {s.phase === "over" ? "Play again" : "Swing!"}
      </button>
      <button type="button" className="game-leave" onClick={leave}>
        Leave the court
      </button>
    </Panel>
  );
}
