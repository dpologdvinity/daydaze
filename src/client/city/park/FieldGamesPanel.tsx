// The park field-games HUD: a launch button near the field, then a panel with
// the game menu, live rules/score/clock and the result, without taking over
// movement (the walk itself is tracked by FieldGamesCourse.tsx). State lives in
// fieldGamesSession.ts; the rules in game/city/park/parkGames.ts.
import { useEffect, useState } from "react";
import {
  FIELD_GAMES,
  FIELD_POINTS,
  fieldResult,
  foundPetal,
  type FieldGame,
  type FieldRun,
} from "../../../game/city/park/parkGames.ts";
import { Panel } from "../../ui/kit/index.ts";
import {
  closeRound,
  fieldGames,
  startMemoryWalk,
  startRound,
} from "./fieldGamesSession.ts";
import "./fieldGames.css";

/** The games in menu order. */
const GAME_IDS = [
  "dash",
  "hunt",
  "memory",
  "stoplight",
  "chase",
] as const satisfies readonly FieldGame[];

/** A marker's display label from the field's point list. */
const label = (id: string | undefined) =>
  FIELD_POINTS.find((point) => point.id === id)?.label;

/** Headline per way a round can end. */
const resultText = {
  finished: "Round complete!",
  time: "Time’s up.",
  strikes: "Three faults. Round over.",
  left: "Round ended. Return to the park start to play again.",
} as const;

/** Memory scores are stars out of 3; the rest are times (ms) shown in seconds. */
function formatBest(game: FieldGame, value: number) {
  return game === "memory"
    ? `${value}/3 stars`
    : `${(value / 1000).toFixed(1)} s`;
}

/** Countdown to the round's limit (`startedAt` and `limit` in performance.now() ms), refreshed every 150 ms. */
function RoundClock({
  startedAt,
  limit,
}: {
  startedAt: number;
  limit: number;
}) {
  const [seconds, setSeconds] = useState(() => Math.ceil(limit / 1000));
  useEffect(() => {
    const update = () =>
      setSeconds(
        Math.max(0, Math.ceil((startedAt + limit - performance.now()) / 1000)),
      );
    update();
    const id = window.setInterval(update, 150);
    return () => window.clearInterval(id);
  }, [startedAt, limit]);
  return <span role="timer">{seconds} s left</span>;
}

/** What the player sees during or after a round, by game and result. */
function RoundStatus({
  run,
  light,
  near,
}: {
  run: FieldRun;
  light: "go" | "stop";
  near: boolean;
}) {
  const limit = FIELD_GAMES[run.game].limit;
  if (run.result) {
    return (
      <>
        <p role="status" className="field-status">
          {resultText[run.result]}
          {run.result === "finished" &&
            (run.game === "hunt"
              ? ` All ${run.count} petals found.`
              : ` ${formatBest(run.game, fieldResult(run))}.`)}
        </p>
        {!near && run.result !== "left" && (
          <p>Return to the pink beacon to play again.</p>
        )}
      </>
    );
  }
  if (run.startedAt === null) {
    return (
      <>
        <p>Study this order. It disappears when you begin.</p>
        <ol className="field-clues">
          {run.route.map((id) => (
            <li key={id}>{label(id)}</li>
          ))}
        </ol>
        <button
          type="button"
          className="game-main"
          onClick={startMemoryWalk}
          disabled={!near}
        >
          Begin memory walk
        </button>
        {!near && <p>Return to the starting spot to begin.</p>}
      </>
    );
  }
  return (
    <>
      <p className="game-score">
        <span>
          {run.count}/{run.route.length}{" "}
          {run.game === "hunt"
            ? "petals"
            : run.game === "memory"
              ? "lanterns"
              : run.game === "chase"
                ? "fireflies"
                : "checkpoints"}
        </span>
        {Number.isFinite(limit) && (
          <RoundClock startedAt={run.startedAt} limit={limit} />
        )}
      </p>
      {run.game === "hunt" ? (
        <ul className="field-clues" aria-label="Petal clues">
          {run.route.map((id, i) => {
            const found = foundPetal(run, i);
            return (
              <li key={id} data-found={found}>
                {label(id)}
                {found && " · Found"}
              </li>
            );
          })}
        </ul>
      ) : run.game === "memory" ? (
        <p role="status">
          {run.strikes}/3 wrong turns. Follow the order you memorized.
        </p>
      ) : (
        <p
          role="status"
          className="field-status"
          data-light={run.game === "stoplight" ? light : undefined}
        >
          {run.game === "stoplight" && (
            <strong>{light === "go" ? "GO" : "STOP"} · </strong>
          )}
          {label(run.route[run.count])}
          {run.game === "stoplight" && ` · ${run.strikes}/3 faults`}
        </p>
      )}
    </>
  );
}

/** The launch button and panel; null away from the field unless a run is still showing. */
export function FieldGamesPanel() {
  const { near, run, light, bests } = fieldGames.use();
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!near && !run) setOpen(false);
  }, [near, run]);
  if (!near && !run) return null;
  if (!open && !run) {
    return (
      <button
        type="button"
        className="field-launch"
        onClick={() => setOpen(true)}
      >
        Park field games
      </button>
    );
  }
  const close = () => {
    closeRound();
    setOpen(false);
  };
  const best = run ? bests[run.game] : undefined;
  return (
    <Panel
      title={run ? FIELD_GAMES[run.game].name : "Park field games"}
      className="game-panel field-panel"
      data-playing={Boolean(run && !run.result)}
      onClose={close}
      closeLabel={run?.result || !run ? "Close field games" : "Quit round"}
    >
      {run ? (
        <>
          <RoundStatus run={run} light={light} near={near} />
          {run.result && best !== undefined && (
            <p>Session best · {formatBest(run.game, best)}</p>
          )}
          {run.result && near && (
            <>
              <button
                type="button"
                className="game-main"
                onClick={() => startRound(run.game)}
              >
                Play again
              </button>
              <button type="button" onClick={closeRound}>
                Choose a game
              </button>
            </>
          )}
        </>
      ) : (
        <ul className="field-menu">
          {GAME_IDS.map((id) => (
            <li key={id}>
              <button type="button" onClick={() => startRound(id)}>
                {FIELD_GAMES[id].name}
              </button>
              <p>{FIELD_GAMES[id].rules}</p>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}
