// Unarmed combat on a millisecond clock. Hits, stamina and knockdowns are
// resolved here so NPC bouts and consensual multiplayer challenges share rules.
import { reactionSeconds } from "../social/reactions.ts";

export const FIGHT_MOVES = ["shove", "jab", "guard", "dodge"] as const;
export type FightMove = (typeof FIGHT_MOVES)[number];
export type FighterIndex = 0 | 1;
export type FightKind = "street" | "sparring";

const MOVES = {
  shove: { cost: 12, windup: 180, recovery: 650, stagger: 24, defense: 0 },
  jab: { cost: 20, windup: 250, recovery: 650, stagger: 38, defense: 0 },
  guard: { cost: 5, windup: 0, recovery: 550, stagger: 0, defense: 400 },
  dodge: { cost: 14, windup: 0, recovery: 650, stagger: 0, defense: 450 },
} as const;
const DOWN_MS = Math.ceil(
  (reactionSeconds("trip-fall") + reactionSeconds("get-up")) * 1000,
);
const STAMINA_PER_MS = 0.025;
const MAX_KNOCKDOWNS = 2;

export type Fighter = {
  stamina: number;
  stagger: number;
  knockdowns: number;
  injuries: number;
  downUntil: number;
  action: {
    move: FightMove;
    at: number;
    landed: boolean;
    inRange: boolean;
  } | null;
  hit: number;
  blocks: number;
  hitAt: number;
};
export type Fight = {
  kind: FightKind;
  online: boolean;
  now: number;
  fighters: [Fighter, Fighter];
  winner: FighterIndex | null;
};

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

export function beginFight(
  now: number,
  kind: FightKind,
  online = false,
): Fight {
  return { kind, online, now, fighters: [fighter(), fighter()], winner: null };
}

export function isFightMove(value: unknown): value is FightMove {
  return FIGHT_MOVES.some((move) => move === value);
}

export const opponentOf = (index: FighterIndex): FighterIndex =>
  index === 0 ? 1 : 0;

function readyAt(fighter: Fighter): number {
  const { action } = fighter;
  return Math.max(
    fighter.downUntil,
    fighter.hitAt + 450,
    action ? action.at + MOVES[action.move].recovery : 0,
  );
}

export function canMove(
  fighter: Fighter,
  move: FightMove,
  now: number,
): boolean {
  return now >= readyAt(fighter) && fighter.stamina >= MOVES[move].cost;
}

// Advance to an impact before advancing the clock farther. This also handles
// a long frame crossing both fighters' impact and recovery windows.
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
