// Buzzer & Wheel, game-show night's minigame on the Hotel Rooftop. The rules
// and scoring live in src/game/gameShow.ts; this owns the clue timer (a new
// clue every few seconds), the buzzer, the answer reveal, the wheel's sweep
// and the host's patter. The best total of the visit is reported on close.

import { useEffect, useRef, useState } from "react";
import {
  CLUE_COUNT,
  ROUNDS,
  WEDGES,
  current,
  newShow,
  over,
  playRound,
  total,
  wedgeLabel,
  type Show,
} from "../../game/gameShow.ts";
import { gradeFor } from "../../game/prizes.ts";
import { payoutFor, type PayGrade } from "../../game/wallet.ts";
import { Dialog } from "../Dialog.tsx";
import { hostClosing, hostLine, type HostMoment } from "./host.ts";
import "./GameShow.css";

type Result = { grade: PayGrade; score: number };
type Props = {
  onClose: (result: Result | null) => void;
  reducedMotion?: boolean;
};

/** How long each clue shows before the next, ms. */
const CLUE_MS = 3200;
/** How long the right answer shows after a pick, ms. */
const REVEAL_MS = 1400;
/** One step of the wheel's sweep, ms (a reduced-motion sweep jumps instead). */
const STEP_MS = 90;
/** How long the landing wedge holds before the next round, ms. */
const LAND_MS = 1500;

/** The wedge indices the sweep lights up: a lap, then onward to each landing. */
function sweepPath(landings: readonly number[], from: number): number[] {
  const path: number[] = [];
  let at = from;
  for (const landing of landings) {
    // a full lap, then on to the landing wedge
    const steps =
      WEDGES.length + ((landing - at + WEDGES.length) % WEDGES.length);
    for (let i = 1; i <= steps; i++) path.push((at + i) % WEDGES.length);
    at = landing;
  }
  return path;
}

/**
 * Buzzer & Wheel: eight prompts, three clues each. Buzz early for big points,
 * answer, and a right answer spins the wheel.
 */
export function GameShow({ onClose, reducedMotion = false }: Props) {
  const [show, setShow] = useState<Show | null>(null);
  /** Clues showing for the open round (1 to 3). */
  const [seen, setSeen] = useState(1);
  /** The round's phase: reading clues, picking an answer, showing it, or on the wheel. */
  const [phase, setPhase] = useState<"clues" | "answer" | "reveal" | "wheel">(
    "clues",
  );
  const [pick, setPick] = useState<number | null>(null);
  /** The buzz's clue count, held while the answer is picked. */
  const buzzAt = useRef(1);
  /** The wedge lit on the wheel, and the sweep's landing once it stops. */
  const [lit, setLit] = useState<number | null>(null);
  const [landed, setLanded] = useState(false);
  const [hostSays, setHostSays] = useState(() => hostLine("open", 0));
  const best = useRef<Result | null>(null);
  const startRef = useRef<HTMLButtonElement>(null);
  const timers = useRef<number[]>([]);
  const later = (fn: () => void, ms: number) => {
    timers.current.push(window.setTimeout(fn, ms));
  };
  // a round can't report to a room the player has left
  useEffect(
    () => () => {
      for (const id of timers.current) window.clearTimeout(id);
    },
    [],
  );
  useEffect(() => {
    if (!show) startRef.current?.focus();
  }, [show]);

  const card = show ? current(show) : null;
  const done = show !== null && over(show);
  const round = show ? show.results.length : 0;

  const say = (moment: HostMoment, n = round) =>
    setHostSays(hostLine(moment, n));

  /** Moves on after a round settles: the next prompt or the final tally. */
  const advance = (next: Show) => {
    setShow(next);
    setSeen(1);
    setPick(null);
    setLit(null);
    setLanded(false);
    setPhase("clues");
    if (over(next)) {
      const score = total(next);
      setHostSays(hostLine(hostClosing(score), next.seed));
      if (!best.current || score > best.current.score)
        best.current = { score, grade: gradeFor("game-show", score) };
    }
  };

  // the clue clock: a new clue every few seconds, then a round nobody buzzed
  useEffect(() => {
    if (!show || done || phase !== "clues") return;
    const id = window.setTimeout(() => {
      if (seen < CLUE_COUNT) setSeen(seen + 1);
      else advance(playRound(show, null));
    }, CLUE_MS);
    return () => window.clearTimeout(id);
  }, [show, seen, phase, done]);

  const buzz = () => {
    if (phase !== "clues") return;
    buzzAt.current = seen;
    setPhase("answer");
    say("buzz");
  };

  const answer = (choice: number) => {
    if (!show || !card || phase !== "answer") return;
    const next = playRound(show, { at: buzzAt.current, pick: choice });
    const result = next.results[round];
    setPick(choice);
    setPhase("reveal");
    say(result?.right ? "right" : "wrong");
    later(() => {
      if (!result?.right) return advance(next);
      setPhase("wheel");
      const path = sweepPath(result.wedges, 0);
      const last = path.length - 1;
      let step = 0;
      const tick = () => {
        setLit(path[step] ?? null);
        if (step >= last) {
          setLanded(true);
          const kind =
            WEDGES[result.wedges[result.wedges.length - 1] ?? 0]?.kind;
          if (kind) say(kind);
          later(() => advance(next), LAND_MS);
          return;
        }
        step += 1;
        later(tick, STEP_MS + (step > last - 4 ? 90 * (step - (last - 4)) : 0));
      };
      // a reduced-motion sweep skips straight to the landing
      if (reducedMotion) {
        const landing = result.wedges[result.wedges.length - 1] ?? 0;
        setLit(landing);
        setLanded(true);
        const kind = WEDGES[landing]?.kind;
        if (kind) say(kind);
        later(() => advance(next), LAND_MS);
      } else tick();
    }, REVEAL_MS);
  };

  const start = () => {
    for (const id of timers.current) window.clearTimeout(id);
    timers.current = [];
    setShow(newShow(Math.floor(Math.random() * 1e9)));
    setSeen(1);
    setPick(null);
    setLit(null);
    setLanded(false);
    setPhase("clues");
    setHostSays(hostLine("open", Math.floor(Math.random() * 1e9)));
  };

  return (
    <Dialog
      title="Buzzer & Wheel"
      subtitle="Game-show night: buzz early, answer right, spin the wheel."
      className="gs"
      onClose={() => onClose(best.current)}
    >
      {!show && (
        <section className="gs-intro">
          <p>
            Eight prompts, three clues each. The fewer clues you need, the more
            it pays: 300, 200 or 100. A wrong buzz costs half. A right answer
            spins the wheel.
          </p>
          <button
            ref={startRef}
            type="button"
            className="gs-go"
            onClick={start}
          >
            Play
          </button>
        </section>
      )}
      <p className="gs-host" aria-live="polite">
        <strong>Host:</strong> {hostSays}
      </p>
      {show && card && !done && (
        <section className="gs-play">
          <p className="gs-hud">
            <span>
              Round {round + 1} of {ROUNDS}
            </span>
            <span className="gs-cat">{card.category}</span>
            <span aria-label={`${total(show)} points`}>{total(show)} pts</span>
          </p>
          <ol className="gs-clues" aria-live="polite">
            {card.clues.slice(0, seen).map((clue) => (
              <li key={clue}>{clue}</li>
            ))}
          </ol>
          {phase === "clues" && (
            <button type="button" className="gs-buzz" onClick={buzz}>
              Buzz in!
            </button>
          )}
          {phase !== "clues" && phase !== "wheel" && (
            <div className="gs-answers">
              {card.answers.map((a, i) => (
                <button
                  key={a}
                  type="button"
                  className="gs-answer"
                  data-state={
                    phase !== "reveal"
                      ? undefined
                      : i === card.right
                        ? "right"
                        : i === pick
                          ? "wrong"
                          : undefined
                  }
                  disabled={phase === "reveal"}
                  onClick={() => answer(i)}
                >
                  {a}
                </button>
              ))}
            </div>
          )}
          {phase === "wheel" && (
            <ul className="gs-wheel" aria-label="The wheel">
              {WEDGES.map((w, i) => (
                <li
                  key={wedgeLabel(w)}
                  className="gs-wedge"
                  data-kind={w.kind}
                  data-lit={lit === i ? (landed ? "landed" : "on") : undefined}
                >
                  {wedgeLabel(w)}
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
      {done && show && (
        <section className="gs-result" aria-live="polite">
          <p className="gs-grade">{gradeFor("game-show", total(show))}</p>
          <p>
            {total(show)} points. The house pays{" "}
            <strong>
              {payoutFor(gradeFor("game-show", total(show)))} coins
            </strong>
            .
          </p>
          <div className="gs-actions">
            <button type="button" className="gs-go" onClick={start}>
              Play again
            </button>
            <button type="button" onClick={() => onClose(best.current)}>
              Collect and leave
            </button>
          </div>
        </section>
      )}
    </Dialog>
  );
}
