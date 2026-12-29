// The patisserie's macaron tower overlay: the intro, the press-to-drop keys
// and the score. Lazy-loaded by ui/panels/RoomPanels.tsx while the player is at the stand in
// ../Patisserie.tsx; state and rules are in ./session.ts.
import { useServiceStatus } from "../../../city/weather/daylight.ts";
import { Panel } from "../../../ui/kit/index.ts";
import type { JSX } from "react";
import { height, towerScore } from "../../../../game/minigames/macaronTower.ts";
import { usePressKeys } from "../../shared/useNow.ts";
import { leave, press, start, tower } from "./session.ts";

/**
 * Sucre's stand: drop each macaron as it slides over the tower. Keys (`usePressKeys`): Space or Enter drops, Escape steps away. Starting
 * is disabled while the patisserie is closed.
 */
export function TowerPanel(): JSX.Element {
  const s = tower.use();
  const closed = useServiceStatus("patisserie");
  usePressKeys(s.on && !s.tower.over, press, leave);
  if (!s.on)
    return (
      <Panel
        title="Macaron tower"
        className="game-panel"
        aria-label="Macaron tower"
      >
        <p className="game-call">
          Stack macarons on the stand: drop each one dead over the last, or the
          overhang falls away.
        </p>
        {closed && <p role="status">{closed}</p>}
        <button
          type="button"
          className="game-main"
          disabled={!!closed}
          onClick={() => start(performance.now())}
        >
          Build a tower
        </button>
      </Panel>
    );
  const over = s.tower.over;
  return (
    <Panel
      title="Macaron tower"
      className="game-panel"
      aria-label="Macaron tower"
    >
      <p className="game-score" aria-label="Tower">
        <span>{height(s.tower)} high</span>
        <span>{towerScore(s.tower)} points</span>
      </p>
      <p className="game-call" role="status">
        {over
          ? `It toppled at ${height(s.tower)}: ${s.tower.perfects} perfect`
          : s.perfect
            ? "Perfect!"
            : height(s.tower) === 0
              ? "Drop it when it's over the stand."
              : "Next one…"}
      </p>
      {over && closed && <p role="status">{closed}</p>}
      {over ? (
        <button
          type="button"
          className="game-main"
          disabled={!!closed}
          onClick={() => start(performance.now())}
        >
          Build again
        </button>
      ) : (
        <button
          type="button"
          className="game-main"
          onClick={() => press(performance.now())}
        >
          Drop
        </button>
      )}
      <button type="button" onClick={leave}>
        Step away
      </button>
    </Panel>
  );
}
