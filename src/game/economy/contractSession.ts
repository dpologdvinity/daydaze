// Persistent opt-in short contracts. The existing board picker balances
// ladders and difficulty; only activities with a direct 13+ city route are
// offered, and only an accepted offer can pay on a real prize result.
import { isRecord } from "../core/typed.ts";
import type { RoomId } from "../core/roomTypes.ts";
import { PRIZE_GAMES, type PrizeGame } from "./prizes.ts";
import type { PayGrade } from "./wallet.ts";
import {
  BOARD_SIZE,
  GAME_LADDER,
  contractXp,
  meetsGoal,
  pickContracts,
  textFor,
  type Board,
  type Contract,
  type ContractGoal,
  type History,
} from "./contracts.ts";

/** Direct, public city destinations for supported prize activities. */
export const CONTRACT_DESTINATIONS: Partial<Record<PrizeGame, RoomId>> = {
  paintball: "paintball",
  "laser-tag": "laser-tag",
  skate: "skatepark",
  bowling: "bowling",
  "mini-golf": "mini-golf",
  karaoke: "karaoke",
  runway: "catwalk",
  "ice-show": "ice-rink",
  gymnastics: "gym",
  barista: "espresso-lab",
  "macaron-tower": "sugar-rush",
};

const unavailable = PRIZE_GAMES.filter((game) => !CONTRACT_DESTINATIONS[game]);
const grades: readonly PayGrade[] = ["C", "B", "A", "S"];

/** The persisted board and its acceptance and activity history. */
export type ContractAction =
  { action: "open" } | { action: "accept" | "decline"; id: string };

export type ContractSession = {
  board: Board;
  history: History;
  accepted: string | null;
  lastCompleted?: PrizeGame;
};

/** An initial deal is saved alongside the player's activity history. */
export function newContractSession(seed: number): ContractSession {
  return {
    board: {
      seed: seed | 0,
      serial: BOARD_SIZE,
      contracts: pickContracts(seed, {}, [], BOARD_SIZE, 0, unavailable),
    },
    history: {},
    accepted: null,
  };
}

/** Rebuild derived labels and XP from validated game and grade identifiers. */
export function cleanContractSession(
  value: unknown,
): ContractSession | undefined {
  if (!isRecord(value) || !isRecord(value.board) || !isRecord(value.history))
    return undefined;
  const { seed, serial, contracts } = value.board;
  if (
    typeof seed !== "number" ||
    !Number.isSafeInteger(seed) ||
    typeof serial !== "number" ||
    !Number.isSafeInteger(serial) ||
    serial < BOARD_SIZE ||
    serial > 1e9 ||
    !Array.isArray(contracts) ||
    contracts.length !== BOARD_SIZE
  )
    return undefined;
  const cleaned: Contract[] = [];
  for (const row of contracts) {
    if (!isRecord(row) || !isRecord(row.goal)) return undefined;
    const game = PRIZE_GAMES.find(
      (g) => g === row.game && CONTRACT_DESTINATIONS[g],
    );
    if (
      !game ||
      cleaned.some((c) => c.game === game || c.id === row.id) ||
      typeof row.id !== "string" ||
      !row.id.startsWith(game + "#")
    )
      return undefined;
    const index = Number(row.id.slice(game.length + 1));
    if (
      !Number.isSafeInteger(index) ||
      index < 0 ||
      index >= serial ||
      row.id !== game + "#" + index
    )
      return undefined;
    let goal: ContractGoal;
    if (row.goal.kind === "play") goal = { kind: "play" };
    else if (
      row.goal.kind === "grade" &&
      (row.goal.grade === "B" ||
        row.goal.grade === "A" ||
        row.goal.grade === "S")
    )
      goal = { kind: "grade", grade: row.goal.grade };
    else return undefined;
    const ladder = GAME_LADDER[game];
    cleaned.push({
      id: row.id,
      game,
      goal,
      ladder,
      text: textFor(game, goal),
      xp: { ladder, amount: contractXp(goal) },
    });
  }
  const history: History = {};
  for (const game of PRIZE_GAMES) {
    const row = value.history[game];
    if (
      !isRecord(row) ||
      typeof row.plays !== "number" ||
      !Number.isSafeInteger(row.plays) ||
      row.plays < 0
    )
      continue;
    const best = grades.find((grade) => grade === row.best);
    history[game] = {
      plays: Math.min(row.plays, 99999),
      ...(best ? { best } : {}),
    };
  }
  return {
    board: { seed, serial, contracts: cleaned },
    history,
    accepted: cleaned.find((c) => c.id === value.accepted)?.id ?? null,
    ...(() => {
      const last = PRIZE_GAMES.find((game) => game === value.lastCompleted);
      return last ? { lastCompleted: last } : {};
    })(),
  };
}

/** Accept an existing offer, replacing any previous acceptance. */
export function chooseContract(
  state: ContractSession,
  id: string,
): ContractSession {
  return state.accepted !== id && state.board.contracts.some((c) => c.id === id)
    ? { ...state, accepted: id }
    : state;
}

/** Replace a declined or finished offer without immediately repeating it. */
export function declineContract(
  state: ContractSession,
  id: string,
): ContractSession {
  const old = state.board.contracts.find((c) => c.id === id);
  if (!old) return state;
  const kept = state.board.contracts.filter((c) => c.id !== id);
  const fresh = pickContracts(
    state.board.seed,
    state.history,
    kept,
    1,
    state.board.serial,
    [...unavailable, old.game],
  );
  return {
    ...state,
    accepted: state.accepted === id ? null : state.accepted,
    board: {
      ...state.board,
      serial: state.board.serial + fresh.length,
      contracts: [...kept, ...fresh],
    },
  };
}

/** Record the real grade, satisfying an accepted contract at most once. */
export function finishContractGame(
  state: ContractSession,
  game: PrizeGame,
  grade: PayGrade,
  claim: string | null = state.accepted,
) {
  const old = state.history[game];
  const best =
    old?.best && grades.indexOf(old.best) > grades.indexOf(grade)
      ? old.best
      : grade;
  const next = {
    ...state,
    history: {
      ...state.history,
      [game]: { plays: Math.min((old?.plays ?? 0) + 1, 99999), best },
    },
  };
  const completed =
    state.board.contracts.find(
      (c) =>
        c.id === state.accepted &&
        c.id === claim &&
        c.game === game &&
        meetsGoal(c.goal, grade),
    ) ?? null;
  return {
    state: completed
      ? {
          ...declineContract(next, completed.id),
          lastCompleted: completed.game,
        }
      : next,
    completed,
  };
}
