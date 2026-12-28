// Where finished games hand in their score. The app grades it against the
// saved best and pays out, and the prize card and confetti read the result.
import type { Bests, Prize, PrizeGame } from "../../../game/economy/prizes.ts";
import { createStore } from "../../rooms/shared/store.ts";

const NO_BESTS: Bests = {};

/**
 * Finished games hand their score in here; the app grades it against the
 * saved best, pays out and posts the prize, which the card and the confetti
 * show.
 */
export const prizeDesk = createStore<{
  pending: { game: PrizeGame; score: number } | null;
  /** Scores that finished while another was being paid or its card was up
   * (the Runway Walk hands in two at once); each is paid in turn. */
  queue: { game: PrizeGame; score: number }[];
  shown: Prize | null;
  challenge: number;
  xp: number;
  note: string;
  bests: Bests;
  at: number;
  hobbyReceiptId: string | null;
}>({
  pending: null,
  queue: [],
  shown: null,
  /** Coins a daily challenge paid on top, 0 when none was reached. */
  challenge: 0,
  /** XP the finished game added to its ladder. */
  xp: 0,
  /** What the server did with the score (the daily XP left, or why it
   * didn't count); empty for a guest or before it answers. */
  note: "",
  /** The saved personal bests, mirrored here for the scoreboards. */
  bests: NO_BESTS,
  /** performance.now() when `shown` was posted. */
  at: 0,
  hobbyReceiptId: null,
});

export function award(game: PrizeGame, score: number) {
  const { pending, shown, queue } = prizeDesk.get();
  if (pending || shown) prizeDesk.set({ queue: [...queue, { game, score }] });
  else prizeDesk.set({ pending: { game, score } });
}

/** Moves the next queued score up to be paid, once nothing is pending or
 * showing, so a card is never replaced before its time is up. */
function promote() {
  const { pending, shown, queue } = prizeDesk.get();
  if (pending || shown || queue.length === 0) return;
  prizeDesk.set({ pending: queue[0], queue: queue.slice(1) });
}

/** The pending score earned nothing (no prize), so the next one may go. */
export function clearPending() {
  prizeDesk.set({ pending: null });
  promote();
}

export function postPrize(
  prize: Prize,
  challenge: number,
  xp = 0,
  hobbyReceiptId: string | null = null,
) {
  prizeDesk.set({
    pending: null,
    shown: prize,
    challenge,
    xp,
    note: hobbyReceiptId ? "Saving your completion…" : "",
    hobbyReceiptId,
    at: performance.now(),
  });
}

export function dismissPrize() {
  prizeDesk.set({ shown: null, hobbyReceiptId: null });
  promote();
}
