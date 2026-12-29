// The courtside tennis session: a seven-point match against the club pro,
// graded on swing timing by `game/minigames/tennis.ts`.
import {
  ballSeconds,
  gradeSwing,
  matchOver,
  NEW_MATCH,
  play,
  pointsWon,
  type Match,
  type Outcome,
  type Swing,
} from "../../../../game/minigames/tennis.ts";
import { award } from "../../../ui/state/prizeDesk.ts";
import { crowd } from "../../shared/Stands.tsx";
import { createStore } from "../../shared/store.ts";

/**
 * Seven points against the club pro. She feeds each point; the ball comes
 * over the net to you and you swing as it arrives. A swing that's on time
 * sends it back and she returns it, quicker; a perfect one deep in a rally
 * is a winner. Miss and the point is hers.
 */
export type Phase = "off" | "incoming" | "outgoing" | "between" | "over";

/** Seconds your return takes to reach her, and the pause between points. */
export const OUTGOING = 0.9;
const BETWEEN = 1.6;

/** One match: the phase, the points so far, and the ball's timing. */
interface State {
  phase: Phase;
  /** Points played and the current rally length. */
  match: Match;
  /** `performance.now()` ms when the phase started. */
  since: number;
  /** `performance.now()` ms when the incoming ball reaches you (0 outside "incoming"). */
  arrives: number;
  /** How the last swing was graded and what came of it, for the call line. */
  last: { swing: Swing; outcome: Outcome } | null;
}

const OFF: State = {
  phase: "off",
  match: NEW_MATCH,
  since: 0,
  arrives: 0,
  last: null,
};

/** The session store the panel and the scene read. */
export const tennis = createStore(OFF);

/** Serves the next shot: the ball is "incoming" and arrives after `ballSeconds(rally)`, which shortens as the rally goes on. */
function feed(now: number, match: Match) {
  tennis.set({
    phase: "incoming",
    match,
    since: now,
    arrives: now + ballSeconds(match.rally) * 1000,
  });
}

/** Starts a fresh match (also "Play again"). */
export function start(now: number) {
  tennis.set(OFF);
  feed(now, NEW_MATCH);
}

/** Leaves the court, dropping the match (no prize). */
export function leave() {
  tennis.set(OFF);
}

/** Plays a graded swing: a return starts the "outgoing" phase, a winner or a lost point the "between" pause. */
function swing(now: number, s: Swing) {
  const { match, outcome } = play(tennis.get().match, s);
  const last = { swing: s, outcome };
  if (outcome === "rally")
    tennis.set({ phase: "outgoing", match, since: now, last });
  else {
    if (outcome === "winner") crowd.cheer = 1;
    tennis.set({ phase: "between", match, since: now, last });
  }
}

/** `seen` is the phase the button showed: a press on a label the screen
 * hadn't caught up from yet is dropped. */
export function press(now: number, seen?: Phase) {
  const s = tennis.get();
  if (seen !== undefined && seen !== s.phase) return;
  if (s.phase === "incoming") swing(now, gradeSwing((now - s.arrives) / 1000));
  else if (s.phase === "over") start(now);
}

/**
 * The scene calls this each frame: a ball you didn't swing at goes past
 * (graded "late" 0.4 s after it arrives, beyond the 0.32 s reach), your
 * return comes back after OUTGOING seconds, and after the pause between
 * points the next one is fed, or, when the seventh is played, the points won
 * are awarded to the prize desk (once) and the match is over.
 */
export function tick(now: number) {
  const s = tennis.get();
  if (s.phase === "incoming" && now - s.arrives > 400) swing(now, "late");
  else if (s.phase === "outgoing" && now - s.since >= OUTGOING * 1000)
    feed(now, s.match);
  else if (s.phase === "between" && now - s.since >= BETWEEN * 1000) {
    if (matchOver(s.match)) {
      award("tennis", pointsWon(s.match));
      tennis.set({ phase: "over", since: now });
    } else feed(now, s.match);
  }
}
