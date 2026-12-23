// Individual durable receipts, so another tab's enqueue or acknowledgement
// cannot overwrite a different completed score. The server deduplicates IDs.
import { isPrizeGame, type PrizeGame } from "../../game/prizes.ts";
import { isRecord } from "../../game/typed.ts";

export type HobbyScore = {
  accountId: string;
  game: PrizeGame;
  score: number;
  operationId: string;
};
const PREFIX = "daydaze.hobbyScore.v1.";
const keyOf = (entry: HobbyScore) =>
  `${PREFIX}${entry.accountId}.${entry.operationId}`;
const memory = new Map<string, HobbyScore>();

export function queueHobbyScore(entry: HobbyScore): void {
  const key = keyOf(entry);
  memory.set(key, entry);
  try {
    localStorage.setItem(key, JSON.stringify(entry));
  } catch {
    /* storage unavailable */
  }
}

export function acknowledgeHobbyScore(entry: HobbyScore): void {
  const key = keyOf(entry);
  memory.delete(key);
  try {
    localStorage.removeItem(key);
  } catch {
    /* storage unavailable */
  }
}

export function pendingHobbyScores(accountId: string): HobbyScore[] {
  const entries = new Map(memory);
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key?.startsWith(`${PREFIX}${accountId}.`)) continue;
      const raw = localStorage.getItem(key);
      if (!raw) continue;
      const value: unknown = JSON.parse(raw);
      if (
        !isRecord(value) ||
        value.accountId !== accountId ||
        !isPrizeGame(value.game) ||
        typeof value.score !== "number" ||
        !Number.isFinite(value.score) ||
        typeof value.operationId !== "string" ||
        !/^[a-zA-Z0-9-]{1,64}$/.test(value.operationId)
      )
        continue;
      const entry = {
        accountId,
        game: value.game,
        score: value.score,
        operationId: value.operationId,
      };
      if (key === keyOf(entry)) entries.set(key, entry);
    }
  } catch {
    /* storage unavailable */
  }
  return [...entries.values()].filter((entry) => entry.accountId === accountId);
}
