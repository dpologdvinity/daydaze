// Year-round secret chains: multi-stop clue trails through existing, public
// venues. The first clue is pinned in the museum (a hint in the journal points
// there), each inspection names the next venue, and the last stop pays a unique
// keepsake once. Pure; the journal is saved with the player and cleaned on load
// by cleanSecretJournal. Sibling of museumTrails.ts, which it mirrors.
import type { RoomId } from "../rooms.ts";
import type { Vec2 } from "../core/walk.ts";
import {
  cleanLegendJournal,
  mergeLegends,
  type LegendJournal,
} from "./urbanLegends.ts";
import { isRecord } from "../core/typed.ts";

/** One stop: the venue to inspect, the handwritten clue that leads to it, and the note it earns. */
type SecretStop = {
  venue: RoomId;
  at: Vec2;
  clue: string;
  evidence: string;
};
/** A chain: title, the always-visible rumor that points at stop 1, stops in order and the keepsake. */
type SecretChain = {
  title: string;
  rumor: string;
  reward: string;
  stops: readonly SecretStop[];
};
/** The chains by id. Add more rows for new seasons; saved ids must not change. */
export const SECRET_CHAINS = {
  lantern: {
    title: "The lantern loop",
    rumor: "Someone pinned a folded note near the museum guest book.",
    reward: "Brass lantern keepsake",
    stops: [
      {
        venue: "museum",
        at: [2.4, 4.3],
        clue: 'A folded note by the guest book: "Follow the water that feeds the beds."',
        evidence: "Pinned note",
      },
      {
        venue: "garden",
        at: [-3.5, 5.9],
        clue: 'Among the raised beds, a tin tag reads: "Now find the boats that sleep."',
        evidence: "Tin garden tag",
      },
      {
        venue: "marina",
        at: [1, -4],
        clue: 'A ribbon on a mooring post says: "Lights glow where the fish go."',
        evidence: "Mooring ribbon",
      },
      {
        venue: "aquarium",
        at: [6.3, -4],
        clue: "Beside the reef tank, a tiny lantern gleams. It is yours to keep.",
        evidence: "The lantern",
      },
    ],
  },
} as const satisfies Record<string, SecretChain>;
/** One of the SECRET_CHAINS keys. */
export type SecretChainId = keyof typeof SECRET_CHAINS;
/** The chain ids in a fixed order, for iterating a journal. */
export const SECRET_CHAIN_IDS = ["lantern"] as const;
/** Saved progress: stops done per chain (the chain's length means finished) and keepsakes earned. */
export type SecretJournal = {
  steps: Record<SecretChainId, number>;
  keepsakes: readonly string[];
  legends?: LegendJournal;
};

/** An empty journal, used before the first inspection. */
const blank = (): SecretJournal => ({ steps: { lantern: 0 }, keepsakes: [] });

/**
 * A journal from untrusted data: step counts are whole numbers within each
 * chain (else 0). Keepsakes are derived from finished chains, once each.
 * Returns undefined when the value is not an object.
 */
export function cleanSecretJournal(value: unknown): SecretJournal | undefined {
  if (!isRecord(value)) return undefined;
  const source = isRecord(value.steps) ? value.steps : {};
  const journal = blank();
  const keepsakes: string[] = [];

  for (const id of SECRET_CHAIN_IDS) {
    const count = source[id];
    const chain = SECRET_CHAINS[id];
    if (
      typeof count === "number" &&
      Number.isInteger(count) &&
      count >= 0 &&
      count <= chain.stops.length
    )
      journal.steps[id] = count;
    if (journal.steps[id] === chain.stops.length) keepsakes.push(chain.reward);
  }
  const legends = cleanLegendJournal(value.legends);
  return { steps: journal.steps, keepsakes, ...(legends ? { legends } : {}) };
}

/** Counts an inspection at `venue` when it is the chain's next stop; otherwise returns `journal` itself. */
export function inspectSecret(
  journal: SecretJournal,
  id: SecretChainId,
  venue: RoomId,
  position: Vec2,
): SecretJournal {
  const chain = SECRET_CHAINS[id];
  const done = journal.steps[id];
  if (!canInspectSecret(journal, id, venue, position)) return journal;
  const finished = done + 1 === chain.stops.length;
  return {
    ...journal,
    steps: { ...journal.steps, [id]: done + 1 },
    keepsakes: finished
      ? [...journal.keepsakes, chain.reward]
      : journal.keepsakes,
  };
}

/** The first/next stop, if a chain has not been finished. */
export function nextSecretStop(
  journal: SecretJournal | undefined,
  id: SecretChainId,
): SecretStop | undefined {
  return SECRET_CHAINS[id].stops[journal?.steps[id] ?? 0];
}

/** A clue is reachable only from its own venue and within two meters of the
 * physical marker on that venue's floor. */
export function canInspectSecret(
  journal: SecretJournal | undefined,
  id: SecretChainId,
  venue: RoomId,
  position: Vec2,
): boolean {
  const stop = nextSecretStop(journal, id);
  return (
    !!stop &&
    stop.venue === venue &&
    Math.hypot(position[0] - stop.at[0], position[1] - stop.at[1]) <= 2
  );
}

/** Keep the larger completed step count on concurrent saves, with keepsakes
 * derived from completed chains. Preserve the base reference when unchanged. */
export function mergeSecretJournals(
  base?: SecretJournal,
  incoming?: SecretJournal,
): SecretJournal | undefined {
  if (!base) return incoming;
  if (!incoming) return base;
  const steps = { ...base.steps };
  const keepsakes: string[] = [];
  for (const id of SECRET_CHAIN_IDS) {
    steps[id] = Math.max(base.steps[id], incoming.steps[id]);
    if (steps[id] === SECRET_CHAINS[id].stops.length)
      keepsakes.push(SECRET_CHAINS[id].reward);
  }
  const legends = mergeLegends(base.legends, incoming.legends);
  if (
    legends === base.legends &&
    SECRET_CHAIN_IDS.every((id) => steps[id] === base.steps[id])
  )
    return base;
  return { steps, keepsakes, ...(legends ? { legends } : {}) };
}

/** Chains worth showing: started, discoverable here, or completed at the
 * museum or the last stop, where the keepsake can be reviewed. */
export function visibleSecretChains(
  venue: RoomId,
  journal?: SecretJournal,
): SecretChainId[] {
  return SECRET_CHAIN_IDS.filter((id) => {
    const done = journal?.steps[id] ?? 0;
    const chain = SECRET_CHAINS[id];
    const next = nextSecretStop(journal, id);
    return next
      ? done > 0 || next.venue === venue
      : venue === "museum" || venue === chain.stops.at(-1)?.venue;
  });
}

/** Applies a reachable inspection to a save. XP is reconciled separately by
 * the shared hobby milestone ledger, both for guests and online accounts. */
export function inspectSecretSave<T extends { secretChains?: SecretJournal }>(
  save: T,
  id: SecretChainId,
  venue: RoomId,
  position: Vec2,
): T {
  const before = save.secretChains ?? blank();
  const secretChains = inspectSecret(before, id, venue, position);
  return secretChains === before ? save : { ...save, secretChains };
}

/** Updates only the optional urban legend portion, preserving the Lantern Loop. */
export function withLegends<T extends { secretChains?: SecretJournal }>(
  save: T,
  legends: LegendJournal | undefined,
): T {
  if (!legends || save.secretChains?.legends === legends) return save;
  const journal = save.secretChains ?? blank();
  return {
    ...save,
    secretChains: { ...journal, legends },
  };
}
