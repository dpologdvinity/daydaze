// Patrol shifts: the Precinct's paid minigame (#400). A shift is TICKETS calls,
// each a small everyday situation; the officer picks warn, ticket, escort or
// help. Arrests here are tickets and escorts only: no weapons, no violence, so
// the whole career is 13+. The result is the same {right, tips} every other
// shift reports, so wages, ranks and the server's judging (shifts.ts) apply
// unchanged. Pure and seeded: the same seed gives the same calls.
import { MAX_TIP, ORDER_POINTS, TICKETS } from "../economy/orders.ts";
import { seeded } from "../minigames/penalty.ts";
import type { ShiftResult } from "../economy/shifts.ts";

/** What the officer can do on a call. */
export const ACTIONS = ["warn", "ticket", "escort", "help"] as const;
export type Action = (typeof ACTIONS)[number];

/** One everyday call. */
export type Situation = {
  readonly id: string;
  /** What the officer sees, one line. */
  readonly text: string;
  /** The one action that settles it. */
  readonly right: Action;
  /** Tip (coins, capped at MAX_TIP when judged) for handling it right:
   * kindness is thanked, tickets are not. */
  readonly thanks: number;
};

/** The pool of handwritten calls (12); a shift draws TICKETS of them. */
export const SITUATIONS: readonly Situation[] = [
  {
    id: "jaywalker",
    text: "Someone strolls across the avenue against the light.",
    right: "warn",
    thanks: 1,
  },
  {
    id: "stereo",
    text: "A car idles at midnight with the stereo shaking the windows.",
    right: "warn",
    thanks: 1,
  },
  {
    id: "fountain-skater",
    text: "A skateboarder is carving laps around the plaza fountain.",
    right: "warn",
    thanks: 1,
  },
  {
    id: "lost-dog",
    text: "A lost dog trots up wearing a tag with a phone number.",
    right: "help",
    thanks: 4,
  },
  {
    id: "litterer",
    text: "A smoothie cup sails out of a window at the bus stop.",
    right: "ticket",
    thanks: 0,
  },
  {
    id: "loading-zone",
    text: "A van has sat in the loading zone since breakfast.",
    right: "ticket",
    thanks: 0,
  },
  {
    id: "meter",
    text: "The meter on Palm Street expired three hours ago.",
    right: "ticket",
    thanks: 0,
  },
  {
    id: "lost-scooter-kid",
    text: "A kid on a scooter has lost the way home as the sun sets.",
    right: "escort",
    thanks: 5,
  },
  {
    id: "tourist",
    text: "A tourist with a map upside down asks the way to the marina.",
    right: "help",
    thanks: 4,
  },
  {
    id: "wallet",
    text: "A kid hands you a wallet they found by the carousel.",
    right: "help",
    thanks: 5,
  },
  {
    id: "lost-child",
    text: "A small child is crying by the fountain, calling for their mom.",
    right: "escort",
    thanks: 5,
  },
  {
    id: "crossing",
    text: "An elderly neighbor waits, unsure, at a busy crossing.",
    right: "escort",
    thanks: 4,
  },
];

/** The shift's calls: TICKETS different situations in a seeded order. */
export function patrolCalls(seed: number): readonly Situation[] {
  const rand = seeded(seed);
  const deck = [...SITUATIONS];
  // Fisher-Yates: every call is different within a shift
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck.slice(0, TICKETS);
}

/** One call's verdict. */
export type Judged = { right: boolean; thanks: number };

/** How one call went: thanks only when the action was the right one. */
export function judge(call: Situation, action: Action): Judged {
  const right = action === call.right;
  return { right, thanks: right ? Math.min(MAX_TIP, call.thanks) : 0 };
}

/** The shift's report, as every station sends it: calls handled right and total
 * tips. Throws a RangeError unless exactly TICKETS calls were judged. */
export function shiftResult(judged: readonly Judged[]): ShiftResult {
  // an unfinished patrol must not settle as a worked shift
  if (judged.length !== TICKETS)
    throw new RangeError(`a patrol is ${TICKETS} calls, got ${judged.length}`);
  return {
    right: judged.filter((j) => j.right).length,
    tips: judged.reduce((n, j) => n + j.thanks, 0),
  };
}

/** The prize score, same scale as the order stations (orders.ts `score`). */
export const prizeScore = (r: ShiftResult): number =>
  r.right * ORDER_POINTS + r.tips;
