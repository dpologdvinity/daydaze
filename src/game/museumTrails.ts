// Ordered museum field trails through existing, public city venues.
import type { RoomId } from "./core/rooms.ts";
import { addXp, type Progression } from "./progression/progression.ts";
import { earn } from "./economy/wallet.ts";
import { isRecord } from "./core/typed.ts";

type TrailStop = { venue: RoomId; clue: string; evidence: string };
type Trail = { title: string; exhibit: string; stops: readonly TrailStop[] };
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
export type TrailId = keyof typeof MUSEUM_TRAILS;
export const TRAIL_IDS = ["craft", "water"] as const;
export type TrailJournal = {
  active: TrailId | null;
  steps: Record<TrailId, number>;
};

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

/** Local guest milestones use the same rank/coin rules as other hobbies. */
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
