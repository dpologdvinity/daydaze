// The scripted arrest overlay after a shoplifter is caught: approach, the
// officer's warning line, cuffs, then the van, stepped on a timer from
// src/game/police/arrest.ts. It calls onDone when the sequence ends so the
// caller applies the penalty. Mounted by `App.tsx` (`finishArrest`). The
// officer's line comes from the handwritten `state-caught-shoplifting` bank in
// `src/game/dialogue/`; styles are `.arrest` in `../styles/panels.css`.

import { Panel } from "../kit/index.ts";
import { useEffect, useState } from "react";
import { loadDialogue, pickLine } from "../../../game/dialogue/pick.ts";
import {
  ARREST_STEPS,
  ARREST_TOTAL_MS,
  arrestStepAt,
} from "../../../game/police/arrest.ts";

// Caption per step. The warning beat is empty because it shows the officer's
// spoken line instead (see `line` below).
const STEP_TEXT = {
  approach: "An officer walks over and stops right next to you.",
  warn: "",
  cuffs: "Cuffs go on, politely.",
  van: "The van doors close. Next stop: the cell block.",
} as const;

/**
 * The scripted arrest: the officer's line plays on the warning beat, then
 * `onDone` fires once, after ARREST_TOTAL_MS. Pass a stable `onDone`: a new
 * function identity restarts the end timer (it is an effect dependency).
 */
export function ArrestSequence({ onDone }: { onDone: () => void }) {
  // The officer's warning, picked once the dialogue banks have loaded ("" until then).
  const [line, setLine] = useState("");
  useEffect(() => {
    // the line banks load lazily: the officer speaks once they're in
    loadDialogue().then(
      () =>
        setLine(
          pickLine({
            role: "police",
            situation: "state-caught-shoplifting",
            rng: Math.random,
          }).text,
        ),
      // A failed load leaves the warning line blank; the sequence still runs.
      () => {},
    );
  }, []);
  // When the sequence began; the step shown is derived from the elapsed time.
  const [started] = useState(() => Date.now());
  const [stepId, setStepId] = useState(ARREST_STEPS[0].id);

  useEffect(() => {
    // Poll the step four times a second; it only changes at beat boundaries.
    const tick = window.setInterval(() => {
      const step = arrestStepAt(Date.now() - started);
      if (step) setStepId(step.id);
    }, 250);
    const end = window.setTimeout(onDone, ARREST_TOTAL_MS);
    return () => {
      window.clearInterval(tick);
      window.clearTimeout(end);
    };
  }, [started, onDone]);

  return (
    <Panel
      title="Arrest"
      className="home-panel arrest"
      role="alert"
      aria-label="Arrest"
    >
      <p className="arrest-line">
        {stepId === "warn" ? line : STEP_TEXT[stepId]}
      </p>
    </Panel>
  );
}
