// Beach (and pool) volleyball's match session: the pure rally engine
// (src/game/minigames/volleyball.ts) on a clock, plus the ball's current
// flight, so the court scene (VolleyCourt.tsx) can draw every touch while the
// panel (VolleyStop.tsx) keeps score. All times are performance.now()
// milliseconds unless a name says seconds. Contact sounds go through
// `playVolleyContact` (swappable in tests with `setVolleyAudio`).
import {
  ballSeconds,
  matchOver,
  NEW_RALLY,
  play,
  type Outcome,
  type Rally,
  type Shot,
} from "../../../game/minigames/volleyball.ts";
import { gradeSwing, type Swing } from "../../../game/minigames/tennis.ts";
import type { PrizeGame } from "../../../game/economy/prizes.ts";
import { award } from "../../ui/state/prizeDesk.ts";
import {
  playVolleyContact,
  type VolleyContact,
} from "../../../audio/volleyballAudio.ts";
import { createStore } from "../../rooms/shared/store.ts";

/** Receives each contact sound: what touched and how loud (0..1). */
export type VolleyCueListener = (kind: VolleyContact, level: number) => void;

/** The active contact-sound callback. */
let cueListener: VolleyCueListener = playVolleyContact;
/** Flight number whose net-impact cue has already fired. */
let netCued = -1;

/** Override the contact audio callback (for tests); restores default when omitted. */
export function setVolleyAudio(listener?: VolleyCueListener): void {
  cueListener = listener ?? playVolleyContact;
}

function cue(kind: VolleyContact, level: number) {
  cueListener(kind, level);
}

/** Where a match is: `off` (no match), `incoming` (a ball is coming to you to
 * dig or spike), `away` (your spike was dug back, the ball is returning),
 * `between` (a point just ended) or `over` (match finished). One rally: the
 * ball comes over, you dig it as it reaches you, then spike the set at its top. */
export type Phase = "off" | "incoming" | "away" | "between" | "over";

/** Seconds your spike takes to land or be dug, and the pause between points. */
const AWAY = 0.9;
const BETWEEN = 1.4;

type VolleyState = {
  phase: Phase;
  match: Rally;
  since: number;
  /** performance.now() the ball is there to hit. */
  arrives: number;
  last: {
    swing: Swing;
    outcome: Outcome;
    /** Which touch it was. */
    touch: Rally["touch"];
  } | null;
  /** The ball's flight now: the shot, its lane across the court (-1..1),
   * performance.now() it was hit and its seconds in the air; `n` counts
   * flights, so a scene can tell a new one from the last. */
  flight: {
    shot: Shot;
    lane: number;
    at: number;
    seconds: number;
    n: number;
  } | null;
  /** Which court: the beach net or the pool. */
  prize: PrizeGame;
};

/** The idle state; also the reset value. */
const OFF: VolleyState = {
  phase: "off",
  match: NEW_RALLY,
  since: 0,
  arrives: 0,
  last: null,
  flight: null,
  prize: "volleyball",
};

/** The one live match (or `OFF`), shared by the panel and the court scene. */
export const volley = createStore<VolleyState>(OFF);

/** Starts a new ball flight (bumping `n`). */
function fly(shot: Shot, now: number, seconds: number, lane: number) {
  const n = (volley.get().flight?.n ?? 0) + 1;
  volley.set({ flight: { shot, lane, at: now, seconds, n } });
}

/** Serves or returns the ball to you: `incoming` for the next touch of `match`; `isServe` plays the serve cue. */
function feed(now: number, match: Rally, isServe = false) {
  const seconds = ballSeconds(match);
  volley.set({
    phase: "incoming",
    match,
    since: now,
    arrives: now + seconds * 1000,
  });
  // their attack picks a new spot across your court; your set goes up from
  // wherever you dug it
  const lane =
    match.touch === "dig"
      ? Math.random() * 2 - 1
      : (volley.get().flight?.lane ?? 0);
  fly(match.touch === "dig" ? "attack" : "set", now, seconds, lane);
  // Cue the serve on a fresh point, or their attack return after a rally dig.
  if (isServe) cue("serve", 0.95);
  else if (match.touch === "dig") cue("hit", 0.75);
}

/** Starts a fresh match on the given court (`prize` picks beach or pool) with a serve. */
export function start(now: number, prize: PrizeGame = volley.get().prize) {
  netCued = -1;
  volley.set({ ...OFF, prize });
  feed(now, NEW_RALLY, true);
}

/** Ends the match and returns to `off`. No prize is awarded. */
export const leave = () => {
  netCued = -1;
  volley.set(OFF);
};

/** Resolves your swing (`s`, graded for timing) against the rally and schedules the ball's next flight. */
function hit(now: number, s: Swing) {
  const before = volley.get();
  const { match, outcome } = play(before.match, s);
  const touch = before.match.touch;
  const last = { swing: s, outcome, touch };
  const lane = before.flight?.lane ?? 0;
  if (outcome === "dug") {
    // your setter puts it up for the spike
    cue("hit", 0.7);
    volley.set({ last });
    feed(now, match);
  } else if (outcome === "rally") {
    cue("hit", 0.85);
    volley.set({ phase: "away", match, since: now, last });
    fly("their-dig", now, AWAY, lane);
  } else {
    volley.set({ phase: "between", match, since: now, last });
    if (outcome === "kill") {
      cue("hit", 1);
      fly("kill", now, 0.55, lane);
    } else if (touch === "dig") {
      cue("miss", 0.8);
      fly("miss", now, 0.6, lane);
    } else {
      // Cue fires from tick() when the ball actually reaches the net.
      fly("net", now, 0.6, lane);
    }
  }
}

/** `seen` is the phase the button showed, so a stale press is dropped. */
export function press(now: number, seen?: Phase) {
  const s = volley.get();
  if (seen !== undefined && seen !== s.phase) return;
  if (s.phase === "incoming") hit(now, gradeSwing((now - s.arrives) / 1000));
  else if (s.phase === "over") start(now);
}

/** Called with each clock reading while playing (the panel's `useNow`): a ball nobody touched drops, a dug
 * spike comes back, and the next point is served. */
export function tick(now: number) {
  const s = volley.get();
  // Fire the net thud when a net-bound spike actually reaches the net.
  if (
    s.phase === "between" &&
    s.flight?.shot === "net" &&
    netCued !== s.flight.n &&
    now - s.flight.at >= s.flight.seconds * 1000
  ) {
    netCued = s.flight.n;
    cue("net", 0.85);
  }
  if (s.phase === "incoming" && now - s.arrives > 400) hit(now, "late");
  else if (s.phase === "away" && now - s.since >= AWAY * 1000)
    feed(now, s.match);
  else if (s.phase === "between" && now - s.since >= BETWEEN * 1000) {
    if (matchOver(s.match)) {
      award(s.prize, s.match.you);
      volley.set({ phase: "over", since: now });
    } else feed(now, s.match, true);
  }
}
