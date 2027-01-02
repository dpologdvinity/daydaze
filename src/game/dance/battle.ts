// Pure rules for crowd-voted dance battles and co-op duets at Pulse and the
// Starlite Roller Disco (#213): the 3-round (45 s) timeline, move hype with
// venue-style bonus and repeat decay, deterministic NPC rivals and 7-dancer
// crowd verdicts, the 60/40 final score, and winner tie-breaking.
// No React or three.js imports.

import type { RoomId } from "../rooms.ts";
import { mix } from "./idlePlan.ts";
import type { DanceMoveId } from "./moves.ts";
import { crowdStyle, STYLE_MOVES, type DanceStyle } from "./venueDances.ts";

/** Round identifier for a 3-round battle. */
export type BattleRoundId = "warmup" | "signature" | "finale";

/** Whose spotlight is active right now. */
export type Spotlight = "a" | "b" | "both";

/** Battle difficulty when challenging an offline NPC rival. */
export type RivalDifficulty = "warm" | "hot" | "legend";

/** Definition of one round in the standard 3-round battle. */
export type BattleRound = {
  readonly id: BattleRoundId;
  readonly seconds: number;
  readonly turn: "ab" | "ba" | "both";
};

/** The 3-round battle schedule (45 s total). */
export const BATTLE_ROUNDS: readonly BattleRound[] = [
  { id: "warmup", seconds: 15, turn: "ab" },
  { id: "signature", seconds: 15, turn: "ba" },
  { id: "finale", seconds: 15, turn: "both" },
];

/** Total duration of a full dance battle, seconds. */
export const BATTLE_TOTAL_SECONDS = BATTLE_ROUNDS.reduce(
  (sum, r) => sum + r.seconds,
  0,
);

/** Snapshot of where the battle clock stands at `elapsedSec`. */
export type RoundSnapshot = {
  round: number;
  id: BattleRoundId;
  spotlight: Spotlight;
  remaining: number;
  over: boolean;
};

/** Maps elapsed battle seconds to the active round, spotlight, and time left. */
export function roundAt(elapsedSec: number): RoundSnapshot {
  const clamped = Math.max(0, elapsedSec);
  let cursor = 0;
  for (let i = 0; i < BATTLE_ROUNDS.length; i++) {
    const r = BATTLE_ROUNDS[i];
    if (!r) continue;
    const end = cursor + r.seconds;
    if (clamped < end) {
      const into = clamped - cursor;
      const spotlight: Spotlight =
        r.turn === "both"
          ? "both"
          : into < r.seconds / 2
            ? r.turn === "ab"
              ? "a"
              : "b"
            : r.turn === "ab"
              ? "b"
              : "a";
      return {
        round: i,
        id: r.id,
        spotlight,
        remaining: end - clamped,
        over: false,
      };
    }
    cursor = end;
  }
  const last = BATTLE_ROUNDS[BATTLE_ROUNDS.length - 1];
  return {
    round: BATTLE_ROUNDS.length - 1,
    id: last?.id ?? "finale",
    spotlight: "both",
    remaining: 0,
    over: true,
  };
}

/** Result of scoring one move during a battle. */
export type MoveHypeResult = {
  hype: number;
  onStyle: boolean;
  repeated: boolean;
  nextCombo: number;
};

const BASE_MOVE_HYPE = 8;
const MAX_COMBO = 3;
const MAX_MOVE_HYPE = 15;

/**
 * Scores one move played during a battle:
 * - Matching the venue/club-night `style` gives a +15% bonus.
 * - Repeating any move already used in `usedMoves` cuts hype to 40% and resets combo.
 * - Hitting a beat-switch cue (`onBeat`) steps the combo up (capped at 3x).
 */
export function moveHype(
  move: DanceMoveId,
  style: DanceStyle,
  usedMoves: readonly DanceMoveId[],
  onBeat: boolean,
  currentCombo: number,
): MoveHypeResult {
  const onStyle = STYLE_MOVES[style].includes(move);
  const repeated = usedMoves.includes(move);
  if (repeated) {
    const raw = Math.round(BASE_MOVE_HYPE * (onStyle ? 1.15 : 1) * 0.4);
    return {
      hype: Math.max(1, Math.min(MAX_MOVE_HYPE, raw)),
      onStyle,
      repeated: true,
      nextCombo: 1,
    };
  }
  const nextCombo = onBeat
    ? Math.min(MAX_COMBO, Math.max(1, currentCombo) + 1)
    : 1;
  const styleMult = onStyle ? 1.15 : 1;
  const comboMult = 1 + (nextCombo - 1) * 0.25;
  const hype = Math.max(
    1,
    Math.min(MAX_MOVE_HYPE, Math.round(BASE_MOVE_HYPE * styleMult * comboMult)),
  );
  return { hype, onStyle, repeated: false, nextCombo };
}

/** Offline NPC rival roster per venue style. */
const RIVAL_NAMES: Partial<Record<DanceStyle, readonly string[]>> = {
  "hip-hop": ['Mina "808"', "Devon Flux", "Trixie B."],
  house: ["Kira Groove", "Jules Tempo", "Remy Pulse"],
  latin: ["Mateo Sol", "Sofia Fuego", "Nico Ritmo"],
  swing: ["Sonny Glide", "Dolly Spin", "Archie Hop"],
  pop: ["Lulu Star", "Chloe Spark", "Milo Pop"],
  break: ["B-Boy Kaze", "Jaz Freeze", "Axel Toprock"],
  monster: ["Raven Hex", "Vex Night", "Marrow"],
};

const TARGET_PERF: Record<RivalDifficulty, number> = {
  warm: 54,
  hot: 72,
  legend: 88,
};

/** Deterministic plan for an offline venue rival. */
export type NpcRivalPlan = {
  name: string;
  style: DanceStyle;
  difficulty: RivalDifficulty;
  targetPerf: number;
  moves: readonly DanceMoveId[];
};

/** Builds a deterministic rival matched to `room` and the active club night at `ms`. */
export function npcRival(
  room: RoomId,
  ms: number,
  difficulty: RivalDifficulty,
): NpcRivalPlan {
  const style = crowdStyle(room, ms);
  const seed = Math.floor(ms) | 0;
  const names = RIVAL_NAMES[style] ?? ["DJ Pick"];
  const name = names[mix(seed, 17) % names.length] ?? "DJ Pick";
  const pool = STYLE_MOVES[style];
  const moves: DanceMoveId[] = [];
  for (let i = 0; i < 6; i++) {
    const pick = pool[mix(seed, 31 + i) % pool.length];
    if (pick) moves.push(pick);
  }
  return {
    name,
    style,
    difficulty,
    targetPerf: TARGET_PERF[difficulty],
    moves,
  };
}

/** Crowd verdict counts for a dance battle. */
export type BattleVerdict = {
  votesA: number;
  votesB: number;
  voters: number;
};

const NPC_VOTER_COUNT = 7;

/** Deterministic 7-dancer crowd vote tilted by the performance gap (`perfA - perfB`). */
export function npcBattleVerdict(
  perfA: number,
  perfB: number,
  seed: number,
): BattleVerdict {
  const s = Math.floor(seed) | 0;
  const diff = Math.max(-100, Math.min(100, perfA - perfB));
  // Smooth tilt from 0.15 to 0.85 based on performance gap.
  const probA = 0.5 + (diff / 100) * 0.35;
  let votesA = 0;
  for (let i = 0; i < NPC_VOTER_COUNT; i++) {
    const roll = (mix(s, 101 + i) % 1000) / 1000;
    if (roll < probA) votesA++;
  }
  return {
    votesA,
    votesB: NPC_VOTER_COUNT - votesA,
    voters: NPC_VOTER_COUNT,
  };
}

/**
 * Computes the final 0–100 battle score:
 * 60% normalized performance + 40% share of crowd votes.
 */
export function battleScore(
  performance: number,
  votesFor: number,
  totalVoters: number,
): number {
  const perf = Math.max(0, Math.min(100, performance));
  const crowdShare =
    totalVoters > 0 ? Math.max(0, Math.min(1, votesFor / totalVoters)) : 0;
  return Math.max(0, Math.min(100, Math.round(perf * 0.6 + crowdShare * 40)));
}

/** Winner resolution: higher final score, ties broken by raw performance. */
export function resolveWinner(
  scoreA: number,
  scoreB: number,
  perfA: number,
  perfB: number,
): "a" | "b" | "tie" {
  if (scoreA !== scoreB) return scoreA > scoreB ? "a" : "b";
  if (perfA !== perfB) return perfA > perfB ? "a" : "b";
  return "tie";
}
