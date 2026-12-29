// Throwback Trivia at Player 2: a timed ten-question round on 2000s pop
// culture. The questions and scoring live in engine.ts; this owns the
// per-question countdown (a timeout answers -1, counted wrong), the answer
// reveal and the best grade of the visit, reported on close. On trivia night
// (`hosted`) the round also draws from the week's theme, makes the tenth
// question worth double, and puts its points on the room's team scoreboard.

import { useEffect, useRef, useState } from "react";
import { BEST_BONUS } from "../../game/economy/prizes.ts";
import { payoutFor, type PayGrade } from "../../game/economy/wallet.ts";
import { Dialog } from "../Dialog.tsx";
import { reportRound } from "../../client/net/triviaNight.ts";
import { hostLine, hostMoment } from "./host.ts";
import {
  answer,
  correct,
  current,
  grade,
  isFinal,
  newGame,
  over,
  points,
  ROUND,
  SECONDS,
  type Game,
} from "./engine.ts";
import { TeamBoard } from "./TeamBoard.tsx";
import { THEMES, type ThemeId } from "./themes.ts";
import "./Trivia.css";

type Result = { grade: PayGrade; score: number };
type Props = {
  onClose: (result: Result | null) => void;
  /** A trivia night round: the quiz host talks you through it. */
  hosted?: boolean;
  /** The night's theme: a hosted round deals only its questions. */
  theme?: ThemeId;
  reducedMotion?: boolean;
};

/** How long the right answer shows after each pick, ms. */
const REVEAL_MS = 1400;

/**
 * Throwback Trivia at Player 2: ten questions on 2000s pop culture, four
 * answers each, fifteen seconds a question. The cabinet pays on how many
 * you get right.
 */
export function Trivia({ onClose, hosted = false, theme }: Props) {
  const [game, setGame] = useState<Game | null>(null);
  const [left, setLeft] = useState(SECONDS);
  /** The pick being revealed (right answer lit), or null while asking. */
  const [shown, setShown] = useState<number | null>(null);
  /** What the host just said, on a trivia night. */
  const [hostSays, setHostSays] = useState<string | null>(() =>
    hosted ? hostLine("open", Math.floor(Math.random() * 1e9)) : null,
  );
  /** The game's seed, which also picks the host's final line. */
  const seed = useRef(0);
  const best = useRef<Result | null>(null);
  const startRef = useRef<HTMLButtonElement>(null);
  /** The pending answer reveal, cleared on close so a round can't report to a
   * room the player has left. */
  const reveal = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(reveal.current), []);

  useEffect(() => {
    if (!game) startRef.current?.focus();
  }, [game]);

  const card = game ? current(game) : null;
  const done = game !== null && over(game);

  // the question's clock: runs out to a blank answer
  useEffect(() => {
    if (!game || done || shown !== null) return;
    setLeft(SECONDS);
    const started = Date.now();
    const id = window.setInterval(() => {
      const remain = SECONDS - (Date.now() - started) / 1000;
      setLeft(Math.max(0, Math.ceil(remain)));
      if (remain <= 0) pick(-1);
    }, 250);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [game, shown, done]);

  const pick = (choice: number) => {
    if (!game || shown !== null || done) return;
    setShown(choice);
    if (hosted)
      setHostSays(
        hostLine(
          choice === current(game)?.right ? "right" : "wrong",
          game.picks.length,
        ),
      );
    reveal.current = window.setTimeout(() => {
      const next = answer(game, choice);
      setShown(null);
      setGame(next);
      if (hosted && !over(next) && isFinal(next.picks.length))
        setHostSays(hostLine("final", seed.current));
      if (over(next)) {
        if (hosted) {
          setHostSays(hostLine(hostMoment(correct(next)), seed.current));
          reportRound(points(next));
        }
        const r = { score: correct(next), grade: grade(correct(next)) };
        if (!best.current || payoutFor(r.grade) > payoutFor(best.current.grade))
          best.current = r;
      }
    }, REVEAL_MS);
  };

  const start = () => {
    seed.current = Math.floor(Math.random() * 1e9);
    setGame(newGame(seed.current, hosted ? theme : undefined));
    if (hosted) setHostSays(hostLine("open", seed.current));
  };

  return (
    <Dialog
      title={hosted ? "Trivia Night" : "Throwback Trivia"}
      subtitle={
        hosted && theme
          ? `Tonight's theme: ${THEMES.find((t) => t.id === theme)?.label}. The tenth question is worth double.`
          : "Ten questions from the 2000s."
      }
      className="tt"
      onClose={() => onClose(best.current)}
    >
      {!game && (
        <section className="tt-intro">
          <p>
            Ten questions on the music, telly, games and internet of the 2000s.
            Fifteen seconds each.
          </p>
          <button
            ref={startRef}
            type="button"
            className="tt-go"
            onClick={start}
          >
            Play
          </button>
          {hosted && <TeamBoard />}
        </section>
      )}
      {hosted && hostSays && (
        <p className="tt-host" aria-live="polite">
          <strong>Host:</strong> {hostSays}
        </p>
      )}
      {game && card && (
        <section className="tt-play">
          <p className="tt-hud">
            <span>
              Question {game.picks.length + 1} of {ROUND}
            </span>
            {hosted && isFinal(game.picks.length) && (
              <span className="tt-final">Final: double points</span>
            )}
            <span aria-label={`${left} seconds left`}>{left}s</span>
          </p>
          <p className="tt-q" aria-live="polite">
            {card.q}
          </p>
          <div className="tt-answers">
            {card.answers.map((a, i) => (
              <button
                key={a}
                type="button"
                className="tt-answer"
                data-state={
                  shown === null
                    ? undefined
                    : i === card.right
                      ? "right"
                      : i === shown
                        ? "wrong"
                        : undefined
                }
                disabled={shown !== null}
                onClick={() => pick(i)}
              >
                {a}
              </button>
            ))}
          </div>
        </section>
      )}
      {done && game && (
        <section className="tt-result" aria-live="polite">
          <p className="tt-grade">{grade(correct(game))}</p>
          <p>
            {correct(game)} of {ROUND} right.{" "}
            {hosted ? "The house" : "The arcade"} pays{" "}
            <strong>{payoutFor(grade(correct(game)))} coins</strong>, plus{" "}
            {BEST_BONUS} for a new personal best.
          </p>
          {hosted && (
            <>
              <p className="tt-points">
                <strong>{points(game)}</strong>{" "}
                {points(game) === 1 ? "point" : "points"} for your team tonight.
              </p>
              <TeamBoard />
            </>
          )}
          <div className="tt-actions">
            <button type="button" className="tt-go" onClick={start}>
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
