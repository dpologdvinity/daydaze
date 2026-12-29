// Seaside Stadium's penalty shootout panel, part of `activities/stadium`: five
// kicks, each a sweeping direction locked by a press, then a power meter
// where too hard goes over the bar. It renders the overlay for the state in
// `./session.ts` (rules: src/game/minigames/penalty.ts) and is mounted over
// the canvas by `../Stadium.tsx`.

import { Panel } from "../../../ui/kit/index.ts";
import type { JSX } from "react";
import {
  goals,
  KICKS,
  type Outcome,
} from "../../../../game/minigames/penalty.ts";
import { useNow, usePressKeys } from "../../shared/useNow.ts";
import {
  directionAt,
  leave,
  penalties,
  powerAt,
  press,
  start,
} from "./session.ts";

/** The main button's label per phase (idle shows its own start button). */
const ACTION: Record<string, string> = {
  aim: "Pick your spot",
  power: "Strike!",
  flying: "…",
  over: "Go again",
};

/** The commentator's call for the last kick's outcome. */
const CALL: Record<Outcome, string> = {
  goal: "GOAL!",
  saved: "Saved!",
  wide: "Wide",
  over: "Over the bar",
  post: "Off the woodwork",
};

/** The scoreboard glyph per outcome: a filled dot for a goal, a cross otherwise. */
const MARK: Record<Outcome, string> = {
  goal: "●",
  saved: "✕",
  wide: "✕",
  over: "✕",
  post: "✕",
};

/**
 * The penalty shootout overlay: a start button while idle; then five kick
 * marks (open, goal or miss), the last kick's call, the two meters, one
 * action button and a leave button. One input does everything: lock the
 * sweeping direction, then strike at the power shown (too hard, roughly past
 * 0.94 on the meter, rises over the bar). Space or Enter press it and Escape
 * leaves. The meters redraw every animation frame only while sweeping.
 */
export function PenaltyPanel(): JSX.Element {
  const s = penalties.use();
  const playing = s.phase !== "off";
  const now = useNow(s.phase === "aim" || s.phase === "power");
  usePressKeys(playing, press, leave);

  if (!playing)
    return (
      <Panel title="Penalties" className="game-panel" aria-label="Penalties">
        <p className="game-call">Five penalties against the keeper.</p>
        <button
          type="button"
          className="game-main"
          onClick={() => start(performance.now())}
        >
          Take penalties
        </button>
      </Panel>
    );

  const last = s.game.results[s.game.results.length - 1];
  const scored = goals(s.game);
  return (
    <Panel title="Penalties" className="game-panel" aria-label="Penalties">
      <p className="game-score" aria-label="Kicks">
        {Array.from({ length: KICKS }, (_, i) => {
          const r = s.game.results[i];
          return (
            <span
              key={i}
              className={r ? `kick-${r === "goal" ? "in" : "out"}` : ""}
            >
              {r ? MARK[r] : "○"}
            </span>
          );
        })}
      </p>
      <p className="game-call" role="status">
        {s.phase === "over"
          ? `${scored} of ${KICKS}${scored === KICKS ? ": perfect!" : scored >= 4 ? ": ice cold" : ""}`
          : s.phase === "flying" || !last
            ? ""
            : CALL[last]}
      </p>
      <label className="game-meter">
        Direction
        <meter
          min={-1.2}
          max={1.2}
          value={s.phase === "aim" ? directionAt(now, s.since) : s.direction}
        />
      </label>
      <label className="game-meter">
        Power
        <meter
          min={0}
          max={1}
          high={0.85}
          optimum={0.55}
          value={s.phase === "power" ? powerAt(now, s.since) : 0}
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
        Leave the pitch
      </button>
    </Panel>
  );
}
