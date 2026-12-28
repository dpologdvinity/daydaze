// Photon Zone's laser tag and Splat City's paintball panels: one TagPanel over
// either TagGame session from ./session.ts, with each venue's own words. A
// round is sixty seconds; a hit on you stuns you for a moment.

import { Panel } from "../../../ui/kit/index.ts";
import type { JSX } from "react";
import {
  ROUND_SECONDS,
  roundScore,
  type Shot,
} from "../../../../game/minigames/laserTag.ts";
import { useSceneReady } from "../../../world/ready.ts";
import { laserTag, paintball, type TagGame } from "./session.ts";

const SAID: Record<Shot, string> = {
  tag: "Tagged!",
  miss: "She ducked: wait till she pops out.",
  blocked: "Blocked by cover.",
  recharging: "Reloading…",
};

/** A 60-second round: tap a rival (or her button) while she's out in the
 * open to tag her; keep cover between you when she fires. */
function TagPanel({
  game,
  label,
  intro,
  suitUp,
}: {
  game: TagGame;
  label: string;
  intro: string;
  suitUp: string;
}): JSX.Element {
  const ready = useSceneReady();
  const s = game.store.use();
  const { round } = s;
  if (s.phase === "off")
    return (
      <Panel title={label} className="game-panel" aria-label={label}>
        <p className="game-call">{intro}</p>
        <button
          type="button"
          className="game-main"
          onClick={game.start}
          disabled={!ready}
        >
          {suitUp}
        </button>
      </Panel>
    );
  const stunned = round.t < round.stunUntil;
  return (
    <Panel title={label} className="game-panel" aria-label={label}>
      <p className="game-score" aria-label="Score">
        <span>{roundScore(round)} points</span>
        <span>{Math.ceil(ROUND_SECONDS - round.t)}s</span>
      </p>
      <p className="game-call" role="status">
        {s.phase === "over"
          ? `Round over: ${round.tags} tags, hit ${round.hits} times`
          : stunned
            ? "You're hit! Out for a moment."
            : s.shot && round.t - s.shot.t < 1.2
              ? SAID[s.shot.result]
              : `Tags ${round.tags} · Hits ${round.hits}`}
      </p>
      {s.phase === "playing" ? (
        <div className="venue-games" role="group" aria-label="Fire at">
          {game.names.map((name, i) => (
            <button key={name} type="button" onClick={() => game.fire(i)}>
              Fire at {name}
            </button>
          ))}
        </div>
      ) : (
        <button type="button" className="game-main" onClick={game.start}>
          Play again
        </button>
      )}
      <button type="button" onClick={game.leave}>
        Done
      </button>
    </Panel>
  );
}

/** Photon Zone's laser tag round. */
export function LaserTagPanel(): JSX.Element {
  return (
    <TagPanel
      game={laserTag}
      label="Laser tag"
      intro="Sixty seconds. Tag a rival when she pops out from cover; she fires back, so keep cover between you."
      suitUp="Suit up"
    />
  );
}

/**
 * Splat City's speedball round, the same game as laser tag in paintball words.
 */
export function PaintballPanel(): JSX.Element {
  return (
    <TagPanel
      game={paintball}
      label="Paintball"
      intro="Sixty seconds of speedball. Mark a rival when she leans out of a bunker; she shoots back, so stay behind yours."
      suitUp="Gear up"
    />
  );
}
