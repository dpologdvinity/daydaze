// The precinct's patrol panel: the current call's text and four ways to
// handle it. The shift's pay slip shows once the eighth call is settled. It
// reads the shift from `patrolSession` (./patrolSession.ts) and the pay slip
// from the shared shift desk; the rules are in `src/game/police/patrol.ts`.
// Mounted by the HUD's room panels (`ui/panels/RoomPanels.tsx`) at the precinct.
import type { JSX } from "react";
import { ACTIONS, type Action } from "../../../../game/police/patrol.ts";
import { Panel } from "../../../ui/kit/index.ts";
import { useNow } from "../../shared/useNow.ts";
import { shiftDesk } from "../../../ui/state/shiftDesk.ts";
import { patrolSession } from "./patrolSession.ts";

/** The small print under each action's button. */
const HINTS: Record<Action, string> = {
  warn: "a friendly word, no paperwork",
  ticket: "write it up",
  escort: "walk them somewhere safe",
  help: "answer or return something",
};

/**
 * The patrol desk: read the call, pick warn, ticket, escort or help. Between
 * shifts it offers "Start patrol" (disabled, counting down, during the break
 * after a shift); at the end it shows the tally and the pay slip with a
 * "Done" button. The "eight calls" in the intro text is written by hand, while
 * the counters follow the session's calls.
 */
export function PatrolPanel(): JSX.Element {
  const s = patrolSession.store.use();
  const { slip } = shiftDesk.use();
  // the clock only runs while no shift is on (it drives the break countdown)
  const now = useNow(!s.on);
  const wait = Math.max(0, Math.ceil((s.readyAt - now) / 1000));
  if (!s.on)
    return (
      <Panel title="Patrol" className="game-panel" aria-label="Patrol">
        <p className="game-call">
          Take a patrol shift: eight calls, and thanks for handling them well.
        </p>
        <button
          type="button"
          className="game-main"
          disabled={wait > 0}
          onClick={() => patrolSession.start()}
        >
          {wait > 0 ? `Next patrol in ${wait}s` : "Start patrol"}
        </button>
      </Panel>
    );
  const call = s.calls[s.judged.length];
  const right = s.judged.filter((j) => j.right).length;
  const thanks = s.judged.reduce((n, j) => n + j.thanks, 0);
  return (
    <Panel title="Patrol" className="game-panel" aria-label="Patrol">
      <p className="game-score" aria-label="Shift">
        <span>{thanks} thanks</span>
        <span>
          {Math.min(s.judged.length + 1, s.calls.length)}/{s.calls.length}
        </span>
      </p>
      {call ? (
        <>
          <p className="game-call" role="status">
            {call.text}
          </p>
          {ACTIONS.map((a) => (
            <button
              key={a}
              type="button"
              title={HINTS[a]}
              onClick={() => patrolSession.act(a)}
            >
              {a[0]?.toUpperCase()}
              {a.slice(1)}
              <small> {HINTS[a]}</small>
            </button>
          ))}
        </>
      ) : (
        <>
          <p className="game-call" role="status">
            Shift done: {right} of {s.calls.length} right, {thanks} in thanks
          </p>
          {slip && slip.job === "patrol" && (
            <p className="game-call" role="status">
              Paid {slip.coins} coins and {slip.xp} Street XP
            </p>
          )}
          <button type="button" onClick={() => patrolSession.leave()}>
            Done
          </button>
        </>
      )}
    </Panel>
  );
}
