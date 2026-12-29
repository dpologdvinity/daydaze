// Where finished games hand in their score. The app grades it against the
// saved best and pays out, and the prize card and confetti read the result.
import type { Bests, Prize, PrizeGame } from "../../../game/economy/prizes.ts";
import { createStore } from "../../rooms/shared/store.ts";

const NO_BESTS: Bests = {};

/** A prize card waiting for its turn on screen. */
type PostedCard = {
  prize: Prize;
  challenge: number;
  xp: number;
  hobbyReceiptId: string | null;
  at: number;
};

/**
 * Finished games hand their score in here; the app grades it against the
 * saved best, pays out and posts the prize, which the card and the confetti
 * show.
 */
export const prizeDesk = createStore<{
  pending: { game: PrizeGame; score: number } | null;
  /** Scores handed in while another is being paid (the Runway Walk hands in
   * two at once); each is paid in turn, at once, never held for a card. */
  queue: { game: PrizeGame; score: number }[];
  shown: Prize | null;
  /** Cards posted while another is still up; each shows when the one before
   * it is dismissed. Their coins are already paid. */
  later: PostedCard[];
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
  later: [],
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

/** Hand in a finished game's score; queued if another is still being paid. */
export function award(game: PrizeGame, score: number) {
  const { pending, queue } = prizeDesk.get();
  if (pending) prizeDesk.set({ queue: [...queue, { game, score }] });
  else prizeDesk.set({ pending: { game, score } });
}

/** The pending score is done (paid, or it earned nothing): the next one goes. */
export function clearPending() {
  const { queue } = prizeDesk.get();
  prizeDesk.set({ pending: queue[0] ?? null, queue: queue.slice(1) });
}

/**
 * Posts a paid prize's card, or holds it behind the card on screen so a
 * second prize from the same walk doesn't replace the first before it is
 * read. Returns the card's `at`, which a score report uses to tell whether
 * the card is still its own.
 */
export function postPrize(
  prize: Prize,
  challenge: number,
  xp = 0,
  hobbyReceiptId: string | null = null,
): number {
  const card = { prize, challenge, xp, hobbyReceiptId, at: performance.now() };
  const { shown, later } = prizeDesk.get();
  if (shown) prizeDesk.set({ later: [...later, card] });
  else show(card);
  return card.at;
}

function show(card: PostedCard) {
  prizeDesk.set({
    shown: card.prize,
    challenge: card.challenge,
    xp: card.xp,
    note: card.hobbyReceiptId ? "Saving your completion…" : "",
    hobbyReceiptId: card.hobbyReceiptId,
    at: card.at,
  });
}

export function dismissPrize() {
  const [next, ...rest] = prizeDesk.get().later;
  prizeDesk.set({ shown: null, hobbyReceiptId: null, later: rest });
  if (next) show(next);
}
