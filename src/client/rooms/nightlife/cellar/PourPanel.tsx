// The Cellar 214 overlay: hold to pour each wine to its line and score the
// flight. Wording differs by age tier: byTier / flightIntro / WINES (from
// src/game/minigames/winePour.ts) turn wines into juices below the 18+ tier.
// State lives in ./session.ts; the glass on the bar is drawn by ../WineBar.tsx.
import { Panel } from "../../../ui/kit/index.ts";
import { byTier } from "../../../../game/core/age.ts";
import { useEffect, type JSX } from "react";
import {
  flightIntro,
  flightOver,
  flightScore,
  GLASSES,
  LINE,
  WINES,
} from "../../../../game/minigames/winePour.ts";
import { typing, useNow } from "../../shared/useNow.ts";
import { claimSpace } from "../../../world/jump.ts";
import { cellar, hold, leave, levelNow, release, start } from "./session.ts";

/**
 * Pour a flight: hold to pour, let go on the line. Space (while no button
 * has focus) or the "Hold to pour" button starts a pour and releasing ends it;
 * Escape leaves. Space is claimed from the player controller (claimSpace) for
 * as long as a flight is running, so the avatar does not jump. The meter
 * (`now` ticks each animation frame only while pouring) reads the live level
 * from the session.
 */
export function PourPanel(): JSX.Element {
  const s = cellar.use();
  const pouring = s.pouring !== null;
  // animation-frame clock, only running while a hold is in progress
  const now = useNow(pouring);
  const over = flightOver(s.flight);
  useEffect(() => {
    if (!s.on || over) return;
    const releaseSpace = claimSpace();
    const down = (e: KeyboardEvent) => {
      if (typing(e.target) || e.code !== "Space" || e.repeat) return;
      if (e.target instanceof HTMLButtonElement) return;
      e.preventDefault();
      hold(performance.now());
    };
    const up = (e: KeyboardEvent) => {
      if (e.code === "Space") release(performance.now());
      else if (e.code === "Escape") leave();
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      releaseSpace();
    };
  }, [s.on, over]);
  if (!s.on)
    return (
      <Panel
        title={byTier("Wine flight", "Juice flight")}
        className="game-panel"
        aria-label={byTier("Wine flight", "Juice flight")}
      >
        <p className="game-call">{flightIntro()}</p>
        <button type="button" className="game-main" onClick={start}>
          Pour a flight
        </button>
      </Panel>
    );
  const glass = s.flight.pours.length;
  const wine = WINES[glass % WINES.length];
  const last = s.flight.pours[glass - 1];
  return (
    <Panel
      title={byTier("Wine flight", "Juice flight")}
      className="game-panel"
      aria-label={byTier("Wine flight", "Juice flight")}
    >
      <p className="game-score" aria-label="Flight">
        <span>{flightScore(s.flight)} points</span>
        <span>
          Glass {Math.min(glass + (over ? 0 : 1), GLASSES)}/{GLASSES}
        </span>
      </p>
      {/* status line: final score, the pour in progress, the last pour's
          score (0 with a level over 1 means it went over the rim) or the
          first wine to pour */}
      <p className="game-call" role="status">
        {over
          ? `Flight poured: ${flightScore(s.flight)} points`
          : pouring
            ? `Pouring the ${wine?.name}…`
            : last
              ? last.points === 0 && last.level > 1
                ? "Over the rim!"
                : `${last.points} points. Next: ${wine?.name}`
              : `First: ${wine?.name}`}
      </p>
      {!over && (
        <label className="game-meter">
          Glass (the line is at {Math.round(LINE * 100)}%)
          <meter
            min={0}
            max={1}
            low={LINE - 0.06}
            high={LINE + 0.06}
            optimum={LINE}
            value={Math.min(1, levelNow(now))}
          />
        </label>
      )}
      {over ? (
        <button type="button" className="game-main" onClick={start}>
          Pour another
        </button>
      ) : (
        <button
          type="button"
          className="game-main"
          onPointerDown={() => hold(performance.now())}
          onPointerUp={() => release(performance.now())}
          onPointerLeave={() => release(performance.now())}
        >
          Hold to pour
        </button>
      )}
      <button type="button" onClick={leave}>
        Set the bottle down
      </button>
    </Panel>
  );
}
