// The Skee-Ball panel at the Boardwalk Arcade (HTML overlay for
// `../BoardwalkArcade.tsx`): aim and power meters and the press button, driven
// by the session in ./session.ts. Scoring comes from
// src/game/minigames/skeeBall.ts. Space or Enter press the one button and
// Escape walks away (`usePressKeys`); the meters animate from `useNow` (a
// ticking clock).

import { Panel } from "../../../ui/kit/index.ts";
import type { JSX } from "react";
import { BALLS, total } from "../../../../game/minigames/skeeBall.ts";
import { useNow, usePressKeys } from "../../shared/useNow.ts";
import { aimNow, leave, powerNow, press, skee, start } from "./session.ts";

// Button label per phase while a game is running ("over" has its own button).
const ACTION: Record<string, string> = {
  aim: "Set aim",
  power: "Roll!",
  rolling: "…",
};

/** The middle lane: stop the aim (-1 left to 1 right), stop the power (0 to
 * 1), nine balls a game. The aim and power values shown come live from the
 * clock in their phase and are frozen afterward. Note the score and ball count
 * include the ball being rolled (the session records a roll when it is thrown,
 * not when it lands). */
export function SkeePanel(): JSX.Element {
  const s = skee.use();
  const playing = s.phase !== "off";
  const now = useNow(playing && s.phase !== "over");
  usePressKeys(playing && s.phase !== "over", (t) => press(t), leave);
  if (!playing)
    return (
      <Panel title="Skee-Ball" className="game-panel" aria-label="Skee-Ball">
        <p className="game-call">
          Nine balls up the middle lane. Firm and straight for the 50; hard into
          a top corner for a 100.
        </p>
        <button
          type="button"
          className="game-main"
          onClick={() => start(performance.now())}
        >
          Play Skee-Ball
        </button>
      </Panel>
    );
  const aim = s.phase === "aim" ? aimNow(now) : s.aim;
  const power = s.phase === "power" ? powerNow(now) : s.power;
  const rolling = s.phase === "rolling";
  // While the ball is still rolling, keep the displayed score and ball number
  // on the state before this roll landed so the panel does not spoil the result.
  const shownTotal = rolling ? total(s.game) - (s.last ?? 0) : total(s.game);
  const shownBall = Math.min(
    s.game.rolls.length + (s.phase === "over" || rolling ? 0 : 1),
    BALLS,
  );
  return (
    <Panel title="Skee-Ball" className="game-panel" aria-label="Skee-Ball">
      <p className="game-score" aria-label="Score">
        <span>{shownTotal} points</span>
        <span>
          Ball {shownBall}/{BALLS}
        </span>
      </p>
      <p className="game-call" role="status">
        {s.phase === "over"
          ? `Game over: ${total(s.game)} points`
          : s.phase === "rolling" && s.last !== null
            ? s.last === 0
              ? "Gutter!"
              : `${s.last}!`
            : s.phase === "aim"
              ? "Stop the arrow where you want it."
              : "Now the power."}
      </p>
      <label className="game-meter">
        Aim
        <meter
          min={-1}
          max={1}
          low={-0.75}
          high={0.75}
          optimum={0}
          value={aim}
        />
      </label>
      <label className="game-meter">
        Power
        <meter min={0} max={1} value={power} />
      </label>
      {s.phase === "over" ? (
        <button
          type="button"
          className="game-main"
          onClick={() => start(performance.now())}
        >
          Play again
        </button>
      ) : (
        <button
          type="button"
          className="game-main"
          disabled={s.phase === "rolling"}
          onClick={() => press(performance.now(), s.phase)}
        >
          {ACTION[s.phase]}
        </button>
      )}
      <button type="button" onClick={leave}>
        Walk away
      </button>
    </Panel>
  );
}
