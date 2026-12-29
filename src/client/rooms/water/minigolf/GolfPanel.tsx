// Lagoon Links' controls and score card: turn the aim, start the power
// swinging, strike. Keys: arrows turn, Space or Enter press, Escape leaves.
// Keeps its own copies of `typing` and `useNow` rather than the ones in
// shared/useNow.ts. State is `./session.ts`; the ball, aim line and camera are
// `../MiniGolf.tsx`; hole data and totals are `src/game/minigames/minigolf.ts`.

import { Panel } from "../../../ui/kit/index.ts";
import { useEffect, useState, type JSX } from "react";
import { claimSpace } from "../../../world/jump.ts";
import {
  HOLES,
  holeIndex,
  totals,
} from "../../../../game/minigames/minigolf.ts";
import {
  leaveCourse,
  powerAt,
  press,
  startRound,
  turn,
  useCourse,
} from "./session.ts";

// Main button label per phase (the button is disabled while "rolling").
const ACTION: Record<string, string> = {
  aim: "Putt",
  power: "Hit!",
  rolling: "Rolling…",
  holed: "Next hole",
  over: "Play again",
};

/** Whether two [x, z] points are exactly equal (used to tell a holed ball,
 * which the rules snap to the cup, from a ball picked up elsewhere). */
const sameSpot = (a: readonly number[], b: readonly number[]) =>
  a[0] === b[0] && a[1] === b[1];

/** What the starter would call out when a hole is finished: `strokes` taken
 * against `par`; `holed` false means the ball was picked up (too many strokes). */
function holedCall(strokes: number, par: number, holed: boolean): string {
  if (!holed) return `Picked up after ${strokes}`;
  if (strokes === 1) return "Hole in one!";
  const NAMES: Record<number, string> = {
    [-2]: "Eagle!",
    [-1]: "Birdie!",
    0: "Par",
    1: "Bogey",
  };
  return NAMES[strokes - par] ?? `In for ${strokes}`;
}

/** One press of an aim button or arrow key: two degrees. */
const STEP = (2 * Math.PI) / 180;

/** Whether the key event came from a text field (so it is not a game key). */
function typing(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement
  );
}

/** Re-renders every animation frame while `running`, returning the frame's
 * timestamp (same clock as `performance.now()`), so the power meter moves. */
function useNow(running: boolean): number {
  const [now, setNow] = useState(() => performance.now());
  useEffect(() => {
    if (!running) return;
    let id = requestAnimationFrame(function tick(t) {
      setNow(t);
      id = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(id);
  }, [running]);
  return now;
}

/** The score card: par per hole and the strokes so far, the current hole
 * marked with `aria-current`. */
function Card(): JSX.Element {
  const { round } = useCourse();
  const at = holeIndex(round);
  return (
    <table className="game-card" aria-label="Score card">
      <thead>
        <tr>
          <th scope="col">Hole</th>
          {HOLES.map((h, i) => (
            <th
              key={h.name}
              scope="col"
              aria-current={at === i && !round.done ? "step" : undefined}
            >
              {i + 1}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        <tr>
          <th scope="row">Par</th>
          {HOLES.map((h) => (
            <td key={h.name}>{h.par}</td>
          ))}
        </tr>
        <tr>
          <th scope="row">You</th>
          {HOLES.map((h, i) => (
            <td key={h.name}>{i <= at ? round.strokes[i] || "" : ""}</td>
          ))}
        </tr>
      </tbody>
    </table>
  );
}

/**
 * Lagoon Links' controls: turn the aim, then one button to start the power
 * swinging and strike at what it shows. The arrows turn, Space or Enter
 * press, Escape leaves.
 */
export function GolfPanel(): JSX.Element {
  const course = useCourse();
  const now = useNow(course.phase === "power");

  useEffect(() => {
    if (course.phase === "off") return;
    const releaseSpace = claimSpace();
    const key = (e: KeyboardEvent) => {
      if (typing(e.target) || e.altKey || e.ctrlKey || e.metaKey) return;
      if (e.code === "Space" || e.code === "Enter") {
        if (e.target instanceof HTMLButtonElement) return;
        e.preventDefault();
        press(performance.now());
      } else if (e.code === "ArrowLeft") {
        e.preventDefault();
        turn(-STEP);
      } else if (e.code === "ArrowRight") {
        e.preventDefault();
        turn(STEP);
      } else if (e.code === "Escape") leaveCourse();
    };
    window.addEventListener("keydown", key);
    return () => {
      window.removeEventListener("keydown", key);
      releaseSpace();
    };
  }, [course.phase]);

  if (course.phase === "off")
    return (
      <Panel title="Mini golf" className="game-panel" aria-label="Mini golf">
        <button type="button" className="game-main" onClick={startRound}>
          Play a round
        </button>
      </Panel>
    );

  const i = holeIndex(course.round);
  const hole = HOLES[i];
  const strokes = course.round.strokes[i];
  const { toPar } = totals(course.round);
  const call =
    course.phase === "over"
      ? `Round over: ${toPar === 0 ? "level par" : toPar > 0 ? `${toPar} over` : `${-toPar} under`}`
      : course.phase === "holed"
        ? holedCall(strokes, hole.par, sameSpot(course.round.ball, hole.cup))
        : `Hole ${i + 1}: ${hole.name}, par ${hole.par}`;
  return (
    <>
      <Card />
      <Panel title="Mini golf" className="game-panel" aria-label="Mini golf">
        <p className="game-call" role="status">
          {course.phase === "rolling" ? "" : call}
        </p>
        <div className="game-row" role="group" aria-label="Aim">
          <button
            type="button"
            aria-label="Aim left"
            disabled={course.phase !== "aim"}
            onClick={() => turn(-STEP)}
          >
            ◀
          </button>
          <span className="game-label">Aim</span>
          <button
            type="button"
            aria-label="Aim right"
            disabled={course.phase !== "aim"}
            onClick={() => turn(STEP)}
          >
            ▶
          </button>
        </div>
        <label className="game-meter">
          Power
          <meter
            min={0}
            max={1}
            low={0.3}
            high={0.8}
            optimum={0.5}
            value={course.phase === "power" ? powerAt(now, course.since) : 0}
          />
        </label>
        <button
          type="button"
          className="game-main"
          disabled={course.phase === "rolling"}
          onClick={() => press(performance.now())}
        >
          {ACTION[course.phase]}
        </button>
        <button type="button" className="game-leave" onClick={leaveCourse}>
          Leave the course
        </button>
      </Panel>
    </>
  );
}
