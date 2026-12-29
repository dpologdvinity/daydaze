// Bassline, the DJ booth rhythm game at Pulse: notes fall down four lanes to a
// 120 BPM chart, and you hit them on the line with D F J K, the arrows or the
// pads. The chart and judging live in engine.ts; this owns the timing loop, the
// drum and mixer sound and the best set of the visit, which is reported once on
// close. Opened lazily from `src/client/ui/panels/Minigames.tsx` and from
// `src/client/ui/hud/JailHud.tsx`; the frame is `../Dialog.tsx`. Timing windows
// widen by the offline adult-only "high" assist (`minigameAssist`, 0 for
// everyone else, so 13+ play is unaffected).

import { useEffect, useRef, useState } from "react";
import { Dialog } from "../Dialog.tsx";
import { playInstrumentNote } from "../../audio/instrumentSynths.ts";
import { DJMixerEngine } from "./mixer.ts";
import {
  DJ_BEAT_COUNT,
  JUDGMENT_LABEL,
  JUDGMENT_WINDOW_MS,
  LANES,
  LANE_KEYS,
  comboMultiplier,
  findHittableNote,
  generateChart,
  judgeWithin,
  laneForKey,
  resultFor,
  tally,
  type Grade,
  type Judgment,
  type Lane,
  type Result,
} from "./engine.ts";
import { minigameAssist } from "../../client/effects/minigameAssist.ts";
import "./Bassline.css";

// Lets the inline styles below set the CSS custom properties Bassline.css reads:
// `--p` (a note's 0-1 fall progress) and `--energy` (crowd meter, 0-1).
declare module "react" {
  interface CSSProperties {
    "--p"?: number;
    "--energy"?: number;
  }
}

/** Chart and backing tempo; the engine puts one note on every beat. */
const BPM = 120;
/** How long a note takes to fall from the top to the hit line, ms. It also
 * pads the end of the set: the set finishes this long after the last note. */
const NOTE_TRAVEL_MS = 1800;
/** The one fixed chart every set plays (deterministic, built at load). */
const CHART = generateChart(DJ_BEAT_COUNT, BPM);
/** Song time of the final note, ms. */
const LAST_NOTE_MS = CHART[CHART.length - 1].timeMs;
// Drum pad per lane into `playInstrumentNote("drums", pad)`: kick (0), snare
// (1), hi-hat (2), crash (5), per `DRUM_LABELS` in `src/audio/instrumentSynths.ts`.
const LANE_DRUM = [0, 1, 2, 5] as const;
// Streak length at which the crowd meter is full: the 4x multiplier tier.
const FULL_ENERGY_STREAK = 30;

/** The result screen's headline per grade. */
const GRADE_LINE: Record<Grade, string> = {
  S: "The floor is yours.",
  A: "The crowd is on its feet.",
  B: "A solid set.",
  C: "A warm-up set. Go again.",
};

/** Which screen the dialog shows. */
type Phase = "intro" | "playing" | "done";

/**
 * Props for the Bassline dialog. `muted` silences the drums, airhorn and
 * backing mix; `reducedMotion` calms the booth animations.
 */
export type BasslineProps = {
  /** Called once: the best result of this visit, or null if no set was finished. */
  onClose: (result: Result | null) => void;
  reducedMotion?: boolean;
  muted?: boolean;
};

/** Decorative silhouettes behind the lanes; hidden from assistive tech. */
function Crowd() {
  // Staggered by a 16th so the crowd bobs in waves rather than in lockstep.
  return (
    <div className="md-crowd" aria-hidden="true">
      {Array.from({ length: 14 }, (_, index) => (
        <svg
          key={index}
          className="md-raver"
          viewBox="0 0 40 64"
          style={{ animationDelay: `${(index % 4) * -125}ms` }}
        >
          <path d="M20 4a8 8 0 1 1 0 16a8 8 0 1 1 0-16zM6 64c0-18 4-34 14-34s14 16 14 34z" />
          {index % 3 === 0 && (
            <path
              className="md-raver-arm"
              d="M30 34l8-26"
              strokeWidth="5"
              strokeLinecap="round"
            />
          )}
        </svg>
      ))}
    </div>
  );
}

/**
 * The Bassline dialog: intro, a timed set, then the result with a replay.
 * Several sets can be played in one visit; only the best is passed to
 * `onClose`.
 */
export function Bassline({
  onClose,
  reducedMotion = false,
  muted = false,
}: BasslineProps) {
  const [phase, setPhase] = useState<Phase>("intro");
  /** This set's judgments so far (a render copy of `judgmentsRef`). */
  const [judgments, setJudgments] = useState<readonly Judgment[]>([]);
  /** Song time in ms, updated each animation frame while playing. */
  const [elapsed, setElapsed] = useState(0);
  /** The finished set shown on the result screen. */
  const [last, setLast] = useState<Result | null>(null);

  /** Mutable source of truth for judgments, so key handlers never read a stale render. */
  const judgmentsRef = useRef<Judgment[]>([]);
  /** Ids of notes already hit or expired (each note is judged once). */
  const judgedIds = useRef(new Set<number>());
  /** `performance.now()` at the set's start; song time is now minus this. */
  const startedAt = useRef(0);
  /** True between `start` and `finish`/`close`; gates input. */
  const running = useRef(false);
  /** The best-scoring set of the visit, reported on close. */
  const best = useRef<Result | null>(null);
  /** Guards `onClose` so it fires once. */
  const closed = useRef(false);
  /** The backing mixer, created on the first unmuted set. */
  const mixer = useRef<DJMixerEngine | null>(null);
  const startRef = useRef<HTMLButtonElement>(null);
  const padRef = useRef<HTMLButtonElement>(null);
  const replayRef = useRef<HTMLButtonElement>(null);

  useEffect(() => () => mixer.current?.dispose(), []);
  useEffect(() => {
    if (muted) mixer.current?.stop();
  }, [muted]);

  useEffect(() => {
    if (phase === "intro") startRef.current?.focus();
    else if (phase === "playing") padRef.current?.focus();
    else replayRef.current?.focus();
  }, [phase]);

  /** Appends a judgment and refreshes the render copy. */
  const record = (judgment: Judgment) => {
    judgmentsRef.current.push(judgment);
    setJudgments([...judgmentsRef.current]);
  };

  /** Marks every note whose hit window has passed as a miss. The Good window
   * here repeats `judgeWithin`'s assist widening, so keep the two in step. */
  const expireNotes = (now: number) => {
    for (const note of CHART) {
      if (
        !judgedIds.current.has(note.id) &&
        now >
          note.timeMs + JUDGMENT_WINDOW_MS.good * (1 + minigameAssist() * 0.25)
      ) {
        judgedIds.current.add(note.id);
        record("miss");
      }
    }
  };

  /** Ends the set: stops the groove, keeps the result if it beats the best
   * score (by score, not grade) and shows the result screen. */
  const finish = () => {
    if (!running.current) return;
    running.current = false;
    mixer.current?.stop();
    const result = resultFor(judgmentsRef.current, CHART.length);
    if (!best.current || result.score > best.current.score) {
      best.current = result;
    }
    setLast(result);
    setPhase("done");
  };

  /** Reports the best set (or null) to the parent, once. Mid-set quits drop
   * the unfinished set. */
  const close = () => {
    if (closed.current) return;
    closed.current = true;
    running.current = false;
    onClose(best.current);
  };

  // The set's clock: one animation-frame loop that expires missed notes,
  // updates `elapsed` and finishes after the last note has fallen.
  useEffect(() => {
    if (phase !== "playing") return;
    let frame = 0;
    const tick = () => {
      const now = performance.now() - startedAt.current;
      expireNotes(now);
      if (now > LAST_NOTE_MS + NOTE_TRAVEL_MS) {
        finish();
        return;
      }
      setElapsed(now);
      frame = window.requestAnimationFrame(tick);
    };
    frame = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(frame);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  /** One press on `lane` (key or pad): plays the drum, judges the nearest
   * note within reach (an empty press is free, never a miss), and fires an
   * airhorn on every 10th streak hit. */
  const hitLane = (lane: Lane) => {
    if (!running.current) return;
    const now = performance.now() - startedAt.current;
    expireNotes(now);
    // Sound is optional: playInstrumentNote never throws when audio is unavailable.
    if (!muted) playInstrumentNote("drums", LANE_DRUM[lane]);
    const note = findHittableNote(
      CHART,
      lane,
      judgedIds.current,
      now,
      minigameAssist(),
    );
    if (!note) return;
    judgedIds.current.add(note.id);
    record(judgeWithin(now - note.timeMs, minigameAssist()));
    const { combo } = tally(judgmentsRef.current);
    if (!muted && combo > 0 && combo % 10 === 0) {
      mixer.current?.triggerAirhorn();
    }
  };

  // Keyboard input while playing: D F J K or arrows, ignoring held-key repeat
  // and shortcut chords.
  useEffect(() => {
    if (phase !== "playing") return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) {
        return;
      }
      const lane = laneForKey(event.key);
      if (lane === null) return;
      event.preventDefault();
      hitLane(lane);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  /** Begins (or replays) a set: clears state, zeroes the clock and starts the
   * backing groove unless muted. */
  const start = () => {
    judgmentsRef.current = [];
    judgedIds.current = new Set();
    startedAt.current = performance.now();
    running.current = true;
    setJudgments([]);
    setElapsed(0);
    setLast(null);
    if (!muted) {
      mixer.current ??= new DJMixerEngine();
      mixer.current.setBpm(BPM);
      mixer.current.start();
    }
    setPhase("playing");
  };

  const { score, combo } = tally(judgments);
  const energy = Math.min(100, Math.round((combo / FULL_ENERGY_STREAK) * 100));
  const feedback = judgments[judgments.length - 1];

  return (
    <Dialog
      title="Bassline"
      subtitle="The DJ booth at Pulse"
      onClose={close}
      className={`md ${reducedMotion ? "md-calm" : ""}`}
    >
      {phase === "intro" && (
        <section className="md-intro">
          <div className="md-vinyl" aria-hidden="true" />
          <p className="md-lede">
            Hit each beat as it lands on the line. Keep the streak going and the
            crowd goes wild.
          </p>
          <div className="md-keycaps" aria-hidden="true">
            {LANE_KEYS.map((key) => (
              <kbd key={key}>{key}</kbd>
            ))}
          </div>
          <p className="md-hint">
            Play with D F J K, the arrow keys, or tap the pads.
          </p>
          <button
            ref={startRef}
            type="button"
            className="md-button md-button-hot"
            onClick={start}
          >
            Start the set
          </button>
        </section>
      )}

      {phase === "playing" && (
        <section className="md-booth" style={{ "--energy": energy / 100 }}>
          <div className="md-hud">
            <p className="md-score">
              <span>Score</span> <strong>{score}</strong>
            </p>
            <p className="md-streak">
              <strong>{combo}</strong> streak{" "}
              <span className="md-multiplier">x{comboMultiplier(combo)}</span>
            </p>
          </div>
          <div className="md-energy-wrap">
            <div
              className="md-energy"
              role="meter"
              aria-label="Crowd energy"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={energy}
            >
              <span className="md-energy-fill" />
            </div>
            <span className="md-energy-label" aria-hidden="true">
              Crowd
            </span>
          </div>
          <div
            className="md-field"
            role="group"
            aria-label={`Bassline set in progress. Score ${score}, streak ${combo}.`}
          >
            {feedback && (
              <span
                key={judgments.length}
                className={`md-feedback md-feedback-${feedback}`}
                aria-hidden="true"
              >
                {JUDGMENT_LABEL[feedback]}
              </span>
            )}
            {LANES.map((lane) => (
              <div className={`md-lane md-lane-${lane}`} key={lane}>
                <div className="md-track">
                  {CHART.filter(
                    (note) =>
                      note.lane === lane &&
                      !judgedIds.current.has(note.id) &&
                      elapsed > note.timeMs - NOTE_TRAVEL_MS,
                  ).map((note) => {
                    const progress =
                      (elapsed - (note.timeMs - NOTE_TRAVEL_MS)) /
                      NOTE_TRAVEL_MS;
                    return (
                      <span
                        key={note.id}
                        className="md-note"
                        style={{ "--p": Math.min(1, Math.max(0, progress)) }}
                      />
                    );
                  })}
                  <span className="md-hit-line" />
                </div>
                <button
                  ref={lane === 0 ? padRef : undefined}
                  type="button"
                  className="md-pad"
                  aria-label={`Hit lane ${LANE_KEYS[lane]}`}
                  onPointerDown={() => hitLane(lane)}
                  // Keyboard activation (Enter/Space) arrives as a click with detail 0.
                  onClick={(event) => {
                    if (event.detail === 0) hitLane(lane);
                  }}
                >
                  {LANE_KEYS[lane]}
                </button>
              </div>
            ))}
          </div>
          <Crowd />
          <p className="md-sr-only" aria-live="polite">
            {score} points. Streak {combo}.
          </p>
        </section>
      )}

      {phase === "done" && last && (
        <section className="md-result">
          <p className="md-grade">
            <span className="md-sr-only">Grade </span>
            {last.grade}
          </p>
          <h3>{GRADE_LINE[last.grade]}</h3>
          <dl className="md-stats">
            <div>
              <dt>Score</dt>
              <dd>{last.score}</dd>
            </div>
            <div>
              <dt>Peak streak</dt>
              <dd>{last.peakStreak}</dd>
            </div>
            <div>
              <dt>Accuracy</dt>
              <dd>{last.accuracy}%</dd>
            </div>
          </dl>
          {best.current && best.current !== last && (
            <p className="md-hint">
              Your best set this visit scored {best.current.score}. That one
              counts when you leave.
            </p>
          )}
          <div className="md-actions">
            <button
              ref={replayRef}
              type="button"
              className="md-button"
              onClick={start}
            >
              Play again
            </button>
            <button
              type="button"
              className="md-button md-button-hot"
              onClick={close}
            >
              Leave the booth
            </button>
          </div>
        </section>
      )}
    </Dialog>
  );
}
