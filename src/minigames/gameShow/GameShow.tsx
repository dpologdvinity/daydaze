// Buzzer & Wheel, game-show night's minigame on the Hotel Rooftop. The rules
// and scoring live in src/game/events/gameShow.ts; this owns the clue timer (a new
// clue every few seconds), the buzzer, the answer reveal, the wheel's sweep
// and the host's patter. The best total of the visit is reported on close.

import { useCallback, useEffect, useRef, useState } from "react";
import {
  CLUE_COUNT,
  ROUNDS,
  WEDGES,
  current,
  newShow,
  over,
  playRound,
  sweepPath,
  total,
  wedgeLabel,
  type Show,
} from "../../game/events/gameShow.ts";
import { BEST_BONUS, gradeFor } from "../../game/economy/prizes.ts";
import { payoutFor, type PayGrade } from "../../game/economy/wallet.ts";
import { Dialog } from "../Dialog.tsx";
import { hostClosing, hostLine, wheelMoment, type HostMoment } from "./host.ts";
import "./GameShow.css";

type Result = { grade: PayGrade; score: number };
type Props = {
  onClose: (result: Result | null) => void;
  reducedMotion?: boolean;
};

/** A new show's seed from the browser's random source (not security-sensitive;
 * it only picks the prompts and the wheel's landings). */
const freshSeed = (): number =>
  crypto.getRandomValues(new Uint32Array(1))[0] ?? 0;

/** How long each clue shows before the next, ms. */
const CLUE_MS = 3200;
/** The slower clue clock for reduced motion, ms. */
const CLUE_MS_SLOW = 7000;
/** How long the right answer shows after a pick, ms. */
const REVEAL_MS = 1400;
/** One step of the wheel's sweep, ms (a reduced-motion sweep jumps instead). */
const STEP_MS = 90;
/** How long the landing wedge holds before the next round, ms. */
const LAND_MS = 1500;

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
  // Cycle the opening and closing banks by play, independently of the random
  // seed used for prompts and wheel landings.
  const playCount = useRef(0);
  const best = useRef<Result | null>(null);
  const startRef = useRef<HTMLButtonElement>(null);
  const buzzRef = useRef<HTMLButtonElement>(null);
  const answersRef = useRef<HTMLDivElement>(null);
  const againRef = useRef<HTMLButtonElement>(null);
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
  // the buzzer, the answers and the final buttons replace each other, so
  // focus follows the one that appears
  useEffect(() => {
    if (!show) return;
    if (over(show)) againRef.current?.focus();
    else if (phase === "clues") buzzRef.current?.focus();
    else if (phase === "answer")
      answersRef.current?.querySelector("button")?.focus();
  }, [show, phase]);
  const done = show !== null && over(show);
  const round = show ? show.results.length : 0;

  const say = (moment: HostMoment, n = round) =>
    setHostSays(hostLine(moment, n));

  /** Moves on after a round settles: the next prompt or the final tally. */
  const advance = useCallback((next: Show) => {
    setShow(next);
    setSeen(1);
    setPick(null);
    setLit(null);
    setLanded(false);
    setPhase("clues");
    if (over(next)) {
      const score = total(next);
      setHostSays(hostLine(hostClosing(score), playCount.current - 1));
      if (!best.current || score > best.current.score)
        best.current = { score, grade: gradeFor("game-show", score) };
    }
  }, []);

  // the clue clock: a new clue every few seconds, then a round nobody buzzed
  useEffect(() => {
    if (!show || done || phase !== "clues") return;
    const id = window.setTimeout(
      () => {
        if (seen < CLUE_COUNT) setSeen(seen + 1);
        else advance(playRound(show, null));
      },
      reducedMotion ? CLUE_MS_SLOW : CLUE_MS,
    );
    return () => window.clearTimeout(id);
  }, [show, seen, phase, done, reducedMotion, advance]);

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
          say(wheelMoment(result.wedges));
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
        say(wheelMoment(result.wedges));
        later(() => advance(next), LAND_MS);
      } else tick();
    }, REVEAL_MS);
  };

  const start = () => {
    for (const id of timers.current) window.clearTimeout(id);
    timers.current = [];
    setShow(newShow(freshSeed()));
    setSeen(1);
    setPick(null);
    setLit(null);
    setLanded(false);
    setPhase("clues");
    setHostSays(hostLine("open", playCount.current));
    playCount.current += 1;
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
            <button
              ref={buzzRef}
              type="button"
              className="gs-buzz"
              onClick={buzz}
            >
              Buzz in!
            </button>
          )}
          {phase !== "clues" && phase !== "wheel" && (
            <div ref={answersRef} className="gs-answers">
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
            , plus {BEST_BONUS} for a new personal best.
          </p>
          <div className="gs-actions">
            <button
              ref={againRef}
              type="button"
              className="gs-go"
              onClick={start}
            >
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
