// The judged-routine panel: a closing ring cues each element and a press scores
// it stuck, near or missed. RoutineCard works over any RoutineSession and is
// shared by other routine games; RoutinePanel is the gym's floor routine.

import { Panel } from "../../../ui/kit/index.ts";
import type { JSX, ReactNode } from "react";
import {
  judgesScore,
  LEAD,
  type Mark,
} from "../../../../game/minigames/gymnastics.ts";
import type { RoutineSession } from "../../shared/routineSession.ts";
import { useNow, usePressKeys } from "../../shared/useNow.ts";
import { floor } from "./session.ts";

/** What the call line says for each mark. */
const MARK: Record<Mark, string> = {
  stuck: "Stuck it!",
  near: "Close",
  miss: "Missed",
};

/** What a routine's panel says: its name, the call before you start, and
 * its buttons. */
export type RoutineWords = {
  region: string;
  intro: string;
  begin: string;
  leave: string;
};

/** A judged routine: press as each element's ring closes, for the judges.
 * `banner` sits under the intro and `result` under the final score, for a
 * room that adds to the routine (the Catwalk's theme and fit check). */
export function RoutineCard({
  session,
  words,
  banner,
  result,
}: {
  session: RoutineSession;
  words: RoutineWords;
  banner?: ReactNode;
  result?: ReactNode;
}): JSX.Element {
  const { store, program, routineTime, start, press, leave } = session;
  const s = store.use();
  const playing = s.phase !== "off";
  const now = useNow(s.phase === "routine");
  usePressKeys(playing, press, leave);
  if (!playing)
    return (
      <Panel
        title={words.region}
        className="game-panel"
        aria-label={words.region}
      >
        <p className="game-call">{words.intro}</p>
        {banner}
        <button
          type="button"
          className="game-main"
          onClick={() => start(performance.now())}
        >
          {words.begin}
        </button>
      </Panel>
    );
  const t = routineTime(now);
  // the next cue is the first unmarked element not yet 0.25 s (the "near"
  // window) behind the clock
  const next = program.findIndex(
    (e, i) => s.routine.marks[i] === null && e.at + 0.25 > t,
  );
  const el = next >= 0 ? program[next] : null;
  // the ring closes from 1 to 0 as the cue arrives
  const ring = el ? Math.max(0, Math.min(1, (el.at - t) / LEAD)) : 0;
  // the most recently marked element, for the call line
  const lastIndex = s.routine.marks.reduce((at, m, i) => (m ? i : at), -1);
  const lastMark = lastIndex >= 0 ? s.routine.marks[lastIndex] : null;
  return (
    <Panel
      title={words.region}
      className="game-panel"
      aria-label={words.region}
    >
      <p className="game-score" aria-label="Score">
        <span>{judgesScore(s.routine, program).toFixed(3)}</span>
        <span>
          {s.phase === "over"
            ? "Final"
            : `${s.routine.marks.filter(Boolean).length}/${program.length}`}
        </span>
      </p>
      <p className="game-call" role="status">
        {s.phase === "over"
          ? `The judges: ${judgesScore(s.routine, program).toFixed(3)}`
          : lastMark && lastIndex >= 0
            ? `${program[lastIndex].name}: ${MARK[lastMark]}`
            : "Here we go…"}
      </p>
      {s.phase === "over" && result}
      <div className="routine-cue" aria-hidden="true">
        <span className="routine-name">{el ? el.name : ""}</span>
        <span
          className="routine-ring"
          style={{
            transform: `scale(${0.35 + ring * 1.4})`,
            opacity: el ? 1 : 0,
          }}
        />
        <span className="routine-target" />
      </div>
      <button
        type="button"
        className="game-main"
        onClick={() => press(performance.now())}
      >
        {s.phase === "over" ? "Go again" : "Now!"}
      </button>
      <button type="button" className="game-leave" onClick={leave}>
        {words.leave}
      </button>
    </Panel>
  );
}

/** The gym's floor routine. */
export function RoutinePanel(): JSX.Element {
  return (
    <RoutineCard
      session={floor}
      words={{
        region: "Floor routine",
        intro:
          "Eight elements. Press as each ring closes; stick them for the judges.",
        begin: "Start the routine",
        leave: "Step off the floor",
      }}
    />
  );
}
