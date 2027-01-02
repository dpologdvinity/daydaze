// The Skee-Ball panel at the Boardwalk Arcade (HTML overlay for
// `../BoardwalkArcade.tsx`): aim and power meters and the press button, driven
// by the session in ./session.ts. Scoring comes from
// src/game/minigames/skeeBall.ts. Space or Enter press the one button and
// Escape walks away (`usePressKeys`); the meters animate from `useNow` (a
// ticking clock).

import { Panel } from "../../../ui/kit/index.ts";
import { useEffect, useMemo, type JSX } from "react";
import { BALLS, total } from "../../../../game/minigames/skeeBall.ts";
import { useEndOnUnmount, useNow, usePressKeys } from "../../shared/useNow.ts";
import { activeTier } from "../../../../game/core/age.ts";
import {
  FESTIVALS,
  type FestivalDefinition,
} from "../../../../game/events/festivals/registry.ts";
import {
  activityOffer,
  admitFestivalRun,
  type FestivalEntry,
  type FestivalRun,
} from "../../../../game/events/festivals/activities.ts";
import {
  readCityDateSnapshot,
  subscribeDevDate,
  useCityDateSnapshot,
  type CityDateSnapshot,
} from "../../../city/weather/season.ts";
import {
  aimNow,
  festivalRemainingMs,
  leave,
  leaveFestival,
  powerNow,
  press,
  skee,
  start,
  startFestival,
  syncFestivalClock,
} from "./session.ts";

/** The existing room panel is mounted only inside the Boardwalk Arcade. */
function festivalEntry(
  snapshot: CityDateSnapshot,
  tier = activeTier(),
): FestivalEntry {
  return {
    room: "boardwalk-arcade",
    tier,
    nowMs: snapshot.nowMs,
    mode: snapshot.source === "live" ? "live" : "preview",
    includePlanned: import.meta.env?.DEV === true,
  };
}

function enterFestival(definitions: readonly FestivalDefinition[]) {
  const run = admitFestivalRun(
    "fair-skee-ball",
    festivalEntry(readCityDateSnapshot()),
    crypto.randomUUID(),
    definitions,
  );
  if (run) startFestival(performance.now(), run);
}

/** Challenge feedback is independent of the normal game meters and score. */
function FestivalRoundFeedback({
  run,
  now,
}: {
  run: FestivalRun | null;
  now: number;
}) {
  if (!run) return null;
  if (run.state === "aborted") {
    return (
      <p role="status">
        {run.reason === "expired"
          ? "Festival challenge time expired."
          : "Festival challenge ended."}{" "}
        Start a new round when available.
      </p>
    );
  }
  if (run.state === "completed") {
    return (
      <p>
        {run.context.mode === "preview"
          ? "Preview result · "
          : "Festival result · "}
        {run.receipt.qualified ? "Target reached!" : "Target missed."}
      </p>
    );
  }
  return (
    <p aria-live="off">
      {run.context.mode === "preview" ? "Preview · " : "Festival challenge · "}
      {Math.ceil(festivalRemainingMs(now) / 1000)} seconds left
    </p>
  );
}

// Button label per phase while a game is running ("over" has its own button).
const ACTION: Record<string, string> = {
  aim: "Set aim",
  power: "Roll!",
  rolling: "…",
};

/** Optional festival catalog override; tests pass an enabled fair. */
type SkeePanelProps = { definitions?: readonly FestivalDefinition[] };

/** The middle lane: stop the aim (-1 left to 1 right), stop the power (0 to
 * 1), nine balls a game. The aim and power values shown come live from the
 * clock in their phase and are frozen afterward. Note the score and ball count
 * include the ball being rolled (the session records a roll when it is thrown,
 * not when it lands). */
export function SkeePanel(props: SkeePanelProps): JSX.Element {
  const { definitions = FESTIVALS } = props;
  const s = skee.use();
  const playing = s.phase !== "off";
  const now = useNow(playing && s.phase !== "over");
  const snapshot = useCityDateSnapshot();
  const tier = activeTier();
  const offer = useMemo(
    () =>
      activityOffer(
        "fair-skee-ball",
        festivalEntry(snapshot, tier),
        definitions,
      ),
    [snapshot, tier, definitions],
  );
  // A real venue exit abandons this round, while StrictMode remounts retain it.
  useEndOnUnmount(leaveFestival, skee);
  useEffect(
    () => subscribeDevDate(() => syncFestivalClock(performance.now())),
    [],
  );
  // Periodic clock correction can shorten a live run before the next press.
  useEffect(() => {
    syncFestivalClock(performance.now());
  }, [snapshot]);
  const challenge = offer && (
    <>
      <p className="game-call">
        {offer.activity.title} · {offer.activity.round.target} points in{" "}
        {offer.activity.maximumRoundMs / 60_000} minutes.
        {snapshot.source !== "live" && " Preview · no progression."}
      </p>
      <button type="button" onClick={() => enterFestival(definitions)}>
        Play festival challenge
      </button>
    </>
  );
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
        {challenge}
        <FestivalRoundFeedback run={s.festival} now={now} />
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
      <FestivalRoundFeedback run={s.festival} now={now} />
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
          {s.festival ? "Play regular game" : "Play again"}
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
      {s.phase === "over" && challenge}
      <button type="button" onClick={leave}>
        Walk away
      </button>
    </Panel>
  );
}
