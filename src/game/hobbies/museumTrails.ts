// Ordered museum field trails through existing, public city venues: the player
// starts a trail at the museum, visits each stop's venue in order and returns to
// the museum to finish. Pure; the journal is saved with the player and cleaned
// on load by cleanTrailJournal.
import type { RoomId } from "../rooms.ts";
import { addXp, type Progression } from "../progression/progression.ts";
import { earn } from "../economy/wallet.ts";
import { isRecord } from "../core/typed.ts";

/** One stop: the venue to visit, the clue the player reads, and the field-note evidence it earns. */
type TrailStop = { venue: RoomId; clue: string; evidence: string };
/** A trail: its title, the museum exhibit it builds toward and its stops in order. */
type Trail = { title: string; exhibit: string; stops: readonly TrailStop[] };
/** The trails by id; each ends back at the museum. */
export const MUSEUM_TRAILS = {
  craft: {
    title: "Made by hand",
    exhibit: "Clay, color and second chances",
    stops: [
      {
        venue: "pottery",
        clue: "On Gallery Row, find the studio with a wheel and kiln.",
        evidence: "Clay and glaze",
      },
      {
        venue: "gallery",
        clue: "Find the gallery where finished artwork hangs on the walls.",
        evidence: "Color and composition",
      },
      {
        venue: "thrift-temple",
        clue: "Visit the secondhand temple where old treasures find a new home.",
        evidence: "Craft and reuse",
      },
      {
        venue: "museum",
        clue: "Bring your field notes back to the heritage museum.",
        evidence: "Made by hand exhibit",
      },
    ],
  },
  water: {
    title: "From garden to sea",
    exhibit: "Living waters",
    stops: [
      {
        venue: "garden",
        clue: "Visit Suburbia's raised beds, where water helps the city grow.",
        evidence: "Garden water",
      },
      {
        venue: "aquarium",
        clue: "Find Uptown's underwater animals at the aquarium.",
        evidence: "Aquatic habitats",
      },
      {
        venue: "marina",
        clue: "Follow Shore Boulevard to the harbor with moored boats.",
        evidence: "Life on the shore",
      },
      {
        venue: "museum",
        clue: "Return to Museo ng Little Manila to assemble your field notes.",
        evidence: "Living waters exhibit",
      },
    ],
  },
} as const satisfies Record<string, Trail>;
/** One of the MUSEUM_TRAILS keys. */
export type TrailId = keyof typeof MUSEUM_TRAILS;
/** The trail ids in a fixed order, for iterating a journal. */
export const TRAIL_IDS = ["craft", "water"] as const;
/** The player's progress. */
export type TrailJournal = {
  /** The trail being followed, or null when none (or the last one was finished). */
  active: TrailId | null;
  /** Stops completed per trail (0 up to the trail's length, which means done). */
  steps: Record<TrailId, number>;
};

/**
 * A journal from untrusted data: step counts must be whole numbers within each
 * trail's length (else 0) and `active` only a known, unfinished trail. Returns
 * undefined when the value is not an object.
 */
export function cleanTrailJournal(value: unknown): TrailJournal | undefined {
  if (!isRecord(value)) return undefined;
  const source = isRecord(value.steps) ? value.steps : {};
  const steps = { craft: 0, water: 0 };
  for (const id of TRAIL_IDS) {
    const count = source[id];
    if (
      typeof count === "number" &&
      Number.isInteger(count) &&
      count >= 0 &&
      count <= MUSEUM_TRAILS[id].stops.length
    )
      steps[id] = count;
  }
  const active =
    TRAIL_IDS.find(
      (id) => id === value.active && steps[id] < MUSEUM_TRAILS[id].stops.length,
    ) ?? null;
  return { active, steps };
}

/**
 * Starts (or resumes) trail `id`, only while standing in the museum and only if
 * it is not already finished; otherwise null. Keeps the steps already done.
 */
export function startTrail(
  journal: TrailJournal | undefined,
  id: TrailId,
  venue: RoomId,
): TrailJournal | null {
  if (venue !== "museum") return null;
  const steps = journal?.steps ?? { craft: 0, water: 0 };
  if (steps[id] >= MUSEUM_TRAILS[id].stops.length) return null;
  return { active: id, steps };
}

/**
 * Counts a visit to `venue` when it is the active trail's next stop; any other
 * visit returns the same journal. Finishing the last stop clears `active`.
 */
export function advanceTrail(
  journal: TrailJournal,
  venue: RoomId,
): TrailJournal {
  const id = journal.active;
  if (!id) return journal;
  const trail = MUSEUM_TRAILS[id];
  if (trail.stops[journal.steps[id]]?.venue !== venue) return journal;
  const count = journal.steps[id] + 1;
  return {
    active: count === trail.stops.length ? null : id,
    steps: { ...journal.steps, [id]: count },
  };
}

/**
 * Applies a venue visit to a save. When a guest finishes a trail (the visit
 * that clears `active`) it earns 25 fame XP and any coins the rank-up pays, by
 * the same rules as other hobbies; otherwise only the journal changes. Returns
 * `save` itself when nothing changed.
 */
export function advanceTrailSave<
  T extends {
    museumTrails?: TrailJournal;
    progression: Progression;
    coins: number;
  },
>(save: T, venue: RoomId, guest: boolean): T {
  if (!save.museumTrails) return save;
  const museumTrails = advanceTrail(save.museumTrails, venue);
  if (museumTrails === save.museumTrails) return save;
  if (!guest || museumTrails.active !== null) return { ...save, museumTrails };
  const reward = addXp(save.progression, "fame", 25);
  return {
    ...save,
    museumTrails,
    progression: reward.progression,
    coins: earn(save.coins, reward.coins),
  };
}
