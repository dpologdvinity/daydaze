// Client session store for offline dance battles and co-op duet sync at
// Pulse and the Starlite Roller Disco (#213). Reuses the pure rules in
// `src/game/dance/battle.ts`, triggers procedural cheers from
// `src/audio/worldSounds.ts`, and pays out through `prizeDesk`.

import { playCheer } from "../../../../audio/worldSounds.ts";
import {
  BATTLE_TOTAL_SECONDS,
  battleScore,
  moveHype,
  npcBattleVerdict,
  npcRival,
  resolveWinner,
  roundAt,
  type BattleVerdict,
  type NpcRivalPlan,
  type RivalDifficulty,
} from "../../../../game/dance/battle.ts";
import type { DanceMoveId } from "../../../../game/dance/moves.ts";
import { nightsAt } from "../../../../game/events/events.ts";
import { nightClock } from "../../../city/events/eventClocks.ts";
import { award } from "../../../ui/state/prizeDesk.ts";
import { createStore } from "../../shared/store.ts";

/** Venues that host dance battles and duets. */
export type BattleVenue = "pulse" | "roller-rink";

/** Final result card payload once the 45 s Finale buzzer sounds. */
export type BattleResult = {
  mode: "battle" | "duet";
  rivalName: string;
  scoreA: number;
  scoreB: number;
  perfA: number;
  perfB: number;
  verdict: BattleVerdict;
  winner: "a" | "b" | "tie";
  uniqueMoves: number;
  bestCombo: number;
  doublePrize: boolean;
};

/** Full client battle state stored in `battle`. */
export type BattleState = {
  phase: "off" | "active" | "over";
  venue: BattleVenue;
  mode: "battle" | "duet";
  difficulty: RivalDifficulty;
  rival: NpcRivalPlan | null;
  startAt: number;
  elapsed: number;
  hypeA: number;
  hypeB: number;
  combo: number;
  bestCombo: number;
  usedMoves: DanceMoveId[];
  lastMove: DanceMoveId | null;
  lastNote: string;
  result: BattleResult | null;
};

const INITIAL: BattleState = {
  phase: "off",
  venue: "pulse",
  mode: "battle",
  difficulty: "hot",
  rival: null,
  startAt: 0,
  elapsed: 0,
  hypeA: 0,
  hypeB: 0,
  combo: 1,
  bestCombo: 1,
  usedMoves: [],
  lastMove: null,
  lastNote: "",
  result: null,
};

/** Shared battle store read by `BattleHud` and `DanceFloor`. */
export const battle = createStore<BattleState>(INITIAL);

/** Starts a new 3-round solo battle or duet sync against a venue rival. */
export function startBattle(
  venue: BattleVenue,
  now: number,
  options: { difficulty?: RivalDifficulty; mode?: "battle" | "duet" } = {},
): void {
  const prev = battle.get();
  const difficulty = options.difficulty ?? prev.difficulty;
  const mode = options.mode ?? "battle";
  const rival = npcRival(venue, now, difficulty);
  battle.set({
    phase: "active",
    venue,
    mode,
    difficulty,
    rival,
    startAt: now,
    elapsed: 0,
    hypeA: 0,
    hypeB: 0,
    combo: 1,
    bestCombo: 1,
    usedMoves: [],
    lastMove: null,
    lastNote:
      mode === "duet"
        ? `Duet with ${rival.name}`
        : `${rival.name} steps into the circle`,
    result: null,
  });
}

/** Updates the preferred rival difficulty before starting. */
export function setDifficulty(difficulty: RivalDifficulty): void {
  battle.set({ difficulty });
}

/** Plays a dance move during an active battle, updating hype and combo. */
export function playMove(move: DanceMoveId, onBeat = false): void {
  const s = battle.get();
  if (s.phase !== "active" || !s.rival) return;
  const scored = moveHype(move, s.rival.style, s.usedMoves, onBeat, s.combo);
  const usedMoves = scored.repeated ? s.usedMoves : [...s.usedMoves, move];
  const hypeA = Math.min(100, s.hypeA + scored.hype);
  const bestCombo = Math.max(s.bestCombo, scored.nextCombo);
  const lastNote = scored.repeated
    ? "Repeat — mix it up!"
    : scored.nextCombo >= 3
      ? `Combo x${scored.nextCombo}! Crowd surges!`
      : scored.onStyle
        ? "On style!"
        : `+${scored.hype} hype`;
  if (!scored.repeated && scored.nextCombo >= 3) {
    try {
      playCheer(Math.min(1, hypeA / 100));
    } catch {
      // Headless tests or muted audio contexts ignore cheer playback.
    }
  }
  battle.set({
    hypeA,
    combo: scored.nextCombo,
    bestCombo,
    usedMoves,
    lastMove: move,
    lastNote,
  });
}

/** Advances the battle clock, rival progress, and finalizes at the buzzer. */
export function tickBattle(now: number): void {
  const s = battle.get();
  if (s.phase !== "active" || !s.rival) return;
  const elapsed = Math.max(0, (now - s.startAt) / 1000);
  const snap = roundAt(elapsed);
  const hypeB = Math.min(
    s.rival.targetPerf,
    Math.round((elapsed / BATTLE_TOTAL_SECONDS) * s.rival.targetPerf),
  );
  if (!snap.over) {
    battle.set({ elapsed, hypeB });
    return;
  }
  const perfA = Math.round(Math.min(100, s.hypeA));
  const perfB = Math.round(s.rival.targetPerf);
  const verdict = npcBattleVerdict(perfA, perfB, s.startAt);
  const scoreA =
    s.mode === "duet"
      ? battleScore(
          Math.round((perfA + perfB) / 2),
          verdict.votesA,
          verdict.voters,
        )
      : battleScore(perfA, verdict.votesA, verdict.voters);
  const scoreB =
    s.mode === "duet"
      ? scoreA
      : battleScore(perfB, verdict.votesB, verdict.voters);
  const winner =
    s.mode === "duet" ? "tie" : resolveWinner(scoreA, scoreB, perfA, perfB);
  const doublePrize = nightsAt(s.venue, nightClock()).length > 0;
  award(
    s.mode === "duet" ? "dance-duet" : "dance-battle",
    scoreA,
    doublePrize ? 2 : 1,
  );
  battle.set({
    phase: "over",
    elapsed: BATTLE_TOTAL_SECONDS,
    hypeB: perfB,
    result: {
      mode: s.mode,
      rivalName: s.rival.name,
      scoreA,
      scoreB,
      perfA,
      perfB,
      verdict,
      winner,
      uniqueMoves: s.usedMoves.length,
      bestCombo: s.bestCombo,
      doublePrize,
    },
  });
}

/** Leaves the battle circle and clears the current state. */
export function leaveBattle(): void {
  battle.set(INITIAL);
}
