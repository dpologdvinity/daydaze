// Unarmed combat on a millisecond clock. Hits, stamina and knockdowns are
// resolved here so NPC bouts and consensual multiplayer challenges share rules.
// Pure and immutable: every step returns a new Fight. Used by the fight HUD in
// src/client/ and, online, driven by the messages in ./consent.ts.
import { reactionSeconds } from "../social/reactions.ts";

/** The four moves: two attacks (shove, jab) and two defenses (guard, dodge). */
export const FIGHT_MOVES = ["shove", "jab", "guard", "dodge"] as const;
export type FightMove = (typeof FIGHT_MOVES)[number];
/** Which side of the bout: 0 or 1. */
export type FighterIndex = 0 | 1;
/** A "street" fight can leave lasting injuries; "sparring" cannot. */
export type FightKind = "street" | "sparring";

// Per-move tuning, all in milliseconds except cost and stagger. `cost` is
// stamina spent (of 100); `windup` is the delay from commit to impact (0 for
// the defenses, which never impact);
// `recovery` is how long the fighter is busy from commitment; `stagger` is added to
// the target on a landed hit; `defense` is how long the move blocks or evades
// an incoming hit after it starts.
const MOVES = {
  shove: { cost: 12, windup: 180, recovery: 650, stagger: 24, defense: 0 },
  jab: { cost: 20, windup: 250, recovery: 650, stagger: 38, defense: 0 },
  guard: { cost: 5, windup: 0, recovery: 550, stagger: 0, defense: 400 },
  dodge: { cost: 14, windup: 0, recovery: 650, stagger: 0, defense: 450 },
} as const;
// How long a knocked-down fighter stays down: the trip-fall plus get-up clips.
const DOWN_MS = Math.ceil(
  (reactionSeconds("trip-fall") + reactionSeconds("get-up")) * 1000,
);
// Stamina regained per ms while ready (25 per second).
const STAMINA_PER_MS = 0.025;
// Knockdowns that end the bout; the opponent wins.
const MAX_KNOCKDOWNS = 2;

/** One side of a bout. Times are on the shared fight clock, in ms. */
export type Fighter = {
  /** 0-100; moves cost stamina, which regenerates while the fighter is ready. */
  stamina: number;
  /** Accumulated hit damage; at 100 the fighter is knocked down and it resets. */
  stagger: number;
  knockdowns: number;
  /** Street fights only: knockdowns that leave a lasting injury. */
  injuries: number;
  /** Clock time at which the fighter is back on their feet. */
  downUntil: number;
  /** The committed move, kept until replaced; `landed` once it has resolved. */
  action: {
    move: FightMove;
    at: number;
    landed: boolean;
    /** Whether the target was in reach when the move was committed. */
    inRange: boolean;
  } | null;
  /** Hits taken and blocks made, for the HUD and results. */
  hit: number;
  blocks: number;
  /** Clock time of the last hit taken; hit-stun blocks acting for 450 ms. */
  hitAt: number;
};
/** A whole bout. `online` bouts use the committed range and add network lag.
 * `now` is the clock the fighters have been stepped to (ms); `winner` is the
 * fighter who landed the second knockdown, null while the bout runs. */
export type Fight = {
  kind: FightKind;
  online: boolean;
  now: number;
  fighters: [Fighter, Fighter];
  winner: FighterIndex | null;
};

// A fresh fighter: full stamina, no damage, ready at once.
const fighter = (): Fighter => ({
  stamina: 100,
  stagger: 0,
  knockdowns: 0,
  injuries: 0,
  downUntil: 0,
  action: null,
  hit: 0,
  blocks: 0,
  hitAt: -Infinity,
});

/** Start a bout at clock time `now` with two fresh fighters. */
export function beginFight(
  now: number,
  kind: FightKind,
  online = false,
): Fight {
  return { kind, online, now, fighters: [fighter(), fighter()], winner: null };
}

/** Type guard for untrusted input (network messages). */
export function isFightMove(value: unknown): value is FightMove {
  return FIGHT_MOVES.some((move) => move === value);
}

/** The other fighter's index. */
export const opponentOf = (index: FighterIndex): FighterIndex =>
  index === 0 ? 1 : 0;

// Earliest time a fighter can act: after being down, hit-stun and the
// recovery of their last move.
function readyAt(fighter: Fighter): number {
  const { action } = fighter;
  return Math.max(
    fighter.downUntil,
    fighter.hitAt + 450,
    action ? action.at + MOVES[action.move].recovery : 0,
  );
}

/** True when the fighter is ready and has the stamina for `move`. */
export function canMove(
  fighter: Fighter,
  move: FightMove,
  now: number,
): boolean {
  return now >= readyAt(fighter) && fighter.stamina >= MOVES[move].cost;
}

// Moves the clock to `now`, regenerating stamina for the time each fighter
// spent ready. stepFight calls it up to each impact first, so a long frame
// crossing both fighters' impact and recovery windows still resolves in order.
function advance(s: Fight, now: number): void {
  for (const f of s.fighters) {
    f.stamina = Math.min(
      100,
      f.stamina +
        Math.max(0, now - Math.max(s.now, readyAt(f))) * STAMINA_PER_MS,
    );
  }
  s.now = now;
}

// Resolves a committed move's impact: a guard or dodge in its defense window
// stops it (a guard also counts a block); otherwise it hits, and 100 stagger
// knocks the target down.
function impact(s: Fight, who: FighterIndex, inRange: boolean): void {
  const source = s.fighters[who];
  const target = s.fighters[opponentOf(who)];
  const action = source.action;
  if (!action) return;
  action.landed = true;
  // Online peers share the range sampled when a move was committed. Their
  // asynchronously relayed positions can differ when the impact is resolved.
  if (
    !(s.online ? action.inRange : inRange) ||
    source.downUntil > s.now ||
    target.downUntil > s.now
  )
    return;
  const defend = target.action;
  if (
    defend &&
    s.now >= defend.at &&
    s.now < defend.at + MOVES[defend.move].defense
  ) {
    if (defend.move === "guard") target.blocks++;
    return;
  }
  target.hit++;
  target.hitAt = s.now;
  target.stagger += MOVES[action.move].stagger;
  if (target.stagger < 100) return;
  target.stagger = 0;
  target.knockdowns++;
  target.injuries += s.kind === "street" ? 1 : 0;
  target.downUntil = s.now + DOWN_MS;
  target.action = null;
  if (target.knockdowns >= MAX_KNOCKDOWNS) s.winner = who;
}

/**
 * Advance the bout to `now`, resolving every impact on the way in time order.
 * Returns the same object if time did not advance or the bout is over.
 * `inRange` is the live range, ignored for online bouts (see `impact`).
 */
export function stepFight(fight: Fight, now: number, inRange = true): Fight {
  if (!Number.isFinite(now) || now <= fight.now || fight.winner !== null)
    return fight;
  const s: Fight = {
    ...fight,
    fighters: [
      {
        ...fight.fighters[0],
        action: fight.fighters[0].action && { ...fight.fighters[0].action },
      },
      {
        ...fight.fighters[1],
        action: fight.fighters[1].action && { ...fight.fighters[1].action },
      },
    ],
  };
  const pending = ([0, 1] as const)
    .flatMap((who) => {
      const action = s.fighters[who].action;
      if (!action || action.landed || !MOVES[action.move].stagger) return [];
      // Online impacts wait an extra 350 ms so both peers can receive the move.
      const at = action.at + MOVES[action.move].windup + (s.online ? 350 : 0);
      return at <= now ? [{ who, at }] : [];
    })
    .sort((a, b) => a.at - b.at);
  for (const { who, at } of pending) {
    advance(s, at);
    impact(s, who, inRange);
    if (s.winner !== null) return s;
  }
  advance(s, now);
  return s;
}

/**
 * Commit `move` for fighter `who` at `now`, after catching the bout up.
 * Silently ignored (returns the stepped bout) if the fighter cannot act.
 */
export function chooseMove(
  fight: Fight,
  who: FighterIndex,
  move: FightMove,
  now: number,
  inRange = true,
): Fight {
  if (!Number.isFinite(now) || now < fight.now) return fight;
  const s = stepFight(fight, now, inRange);
  const f = s.fighters[who];
  if (s.winner !== null || !canMove(f, move, now)) return s;
  const fighters: [Fighter, Fighter] = [...s.fighters];
  fighters[who] = {
    ...f,
    stamina: f.stamina - MOVES[move].cost,
    action: { move, at: now, landed: false, inRange },
  };
  return { ...s, fighters };
}
