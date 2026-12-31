// Beach volleyball's panel: offered when you walk up to the city beach net,
// and the same match panel for the pool court. It keeps the score, the call
// and the Dig/Spike button (Space or Enter); the rally itself plays on the
// court (VolleyCourt.tsx).

import { Panel } from "../../ui/kit/index.ts";
import { useEffect, useState, type JSX } from "react";
import { VOLLEYBALL } from "../../../game/city/layout.ts";
import type { PrizeGame } from "../../../game/economy/prizes.ts";
import { TO_WIN } from "../../../game/minigames/volleyball.ts";
import {
  useNow,
  useEndOnUnmount,
  usePressKeys,
} from "../../rooms/shared/useNow.ts";
import { driving } from "../../world/driving.ts";
import { playerSpot } from "../../world/playerSpot.ts";
import { leave, press, start, tick, volley } from "./volleySession.ts";

/** How close to the net (`VOLLEYBALL` in game/city/layout.ts) the game offers itself, in meters. */
const NEAR = 9;

/** The call line after a resolved touch (a lost one is "too early"/"too late" instead). */
const CALL = {
  dug: "Dug it! Now spike",
  rally: "They dug your spike",
  kill: "Kill!",
  lost: "Their point",
} as const;

/** At the beach net on foot: first to seven against the pair across it. */
export function VolleyStop(): JSX.Element | null {
  const playing = volley.use().phase !== "off";
  const [near, setNear] = useState(false);
  useEffect(() => {
    const id = window.setInterval(() => {
      const d = Math.hypot(
        playerSpot.x - VOLLEYBALL.x,
        playerSpot.z - VOLLEYBALL.z,
      );
      setNear(d < NEAR && !driving.session);
    }, 300);
    return () => window.clearInterval(id);
  }, []);
  if (!playing && !near) return null;
  return <VolleyGame label="Beach volleyball" prize="volleyball" />;
}

/** A volleyball match's panel, for whichever court it's played on: `label` titles it, `prize` names the court's prize game. Ends the match when unmounted. */
export function VolleyGame({
  label,
  prize,
}: {
  label: string;
  prize: PrizeGame;
}): JSX.Element {
  // switching to another game (or leaving the room) ends this one
  useEndOnUnmount(leave);
  const s = volley.use();
  const playing = s.phase !== "off";
  const now = useNow(playing && s.phase !== "over");
  useEffect(() => {
    if (playing) tick(now);
  }, [now, playing]);
  usePressKeys(playing, (t) => press(t), leave);
  if (!playing)
    return (
      <Panel title={label} className="game-panel" aria-label={label}>
        <p className="game-call">
          First to {TO_WIN} against the pair across the net. Dig it as it
          reaches you, then spike the set at the top.
        </p>
        <button
          type="button"
          className="game-main"
          onClick={() => start(performance.now(), prize)}
        >
          Play {label.toLowerCase()}
        </button>
      </Panel>
    );
  const { you, them, touch } = s.match;
  return (
    <Panel title={label} className="game-panel" aria-label={label}>
      <p className="game-score" aria-label="Score">
        <span>
          You {you} · Them {them}
        </span>
        <span>to {TO_WIN}</span>
      </p>
      <p className="game-call" role="status">
        {s.phase === "over"
          ? you >= TO_WIN
            ? `You win, ${you} to ${them}!`
            : `They take it, ${them} to ${you}.`
          : s.last
            ? s.last.outcome === "lost"
              ? s.last.swing === "early"
                ? "Too early!"
                : "Too late!"
              : CALL[s.last.outcome]
            : "Here comes the serve"}
      </p>
      <button
        type="button"
        className="game-main"
        disabled={s.phase !== "incoming" && s.phase !== "over"}
        onClick={() => press(performance.now(), s.phase)}
      >
        {s.phase === "over"
          ? "Play again"
          : touch === "spike"
            ? "Spike!"
            : "Dig!"}
      </button>
      <button type="button" className="game-leave" onClick={leave}>
        Leave the court
      </button>
    </Panel>
  );
}
