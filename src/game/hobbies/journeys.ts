// Optional connected hobby journeys. Steps are derived directly from the
// existing activity records; the journal only remembers a player's selection
// and completed journeys. XP, coins and display items come from those activities.
import { ROOMS } from "../rooms.ts";
import { isOneOf, isRecord } from "../core/typed.ts";
import { canCook, type CookingSave, type RecipeId } from "./cooking.ts";
import type { FarmSave } from "../venues/outdoors/farm.ts";
import type { GardenSave } from "../venues/outdoors/garden.ts";
import type { HomeSave } from "../home/home.ts";
import type { PhotoAssignmentId } from "../photo/photoAssignments.ts";
import type { FishJournal } from "./fishJournal.ts";
import {
  RESTORATION_IDS,
  RESTORATION_PROJECTS,
  type RestorationProjects,
} from "./restoration.ts";
import { eligibleMuseumItems } from "./museumDonations.ts";
import { MUSEUM_TRAILS, type TrailJournal } from "./museumTrails.ts";

export const JOURNEY_IDS = [
  "garden-table",
  "second-life",
  "photo-wall",
  "water-stories",
] as const;
export type JourneyId = (typeof JOURNEY_IDS)[number];
export type JourneyJournal = {
  active: JourneyId | null;
  completed: readonly JourneyId[];
  /** Previously selected routes remain resumable even before the first step. */
  started: readonly JourneyId[];
};

export const JOURNEYS: Record<JourneyId, { title: string; reward: string }> = {
  "garden-table": {
    title: "Garden to table",
    reward: "Harvest Hustle XP, cooking prizes and a plated meal.",
  },
  "second-life": {
    title: "A second life",
    reward: "Restoration Hustle XP and a piece of furniture to show guests.",
  },
  "photo-wall": {
    title: "Through the lens",
    reward:
      "Photo assignment progress and a print on your apartment photo wall.",
  },
  "water-stories": {
    title: "Stories from the water",
    reward:
      "Your catch journal and museum field-trail exhibit or donation certificate.",
  },
};

/** The existing activity records that certify journey steps, including
 * already-earned progress. The save loader depends on the journal codec in
 * this module, so describe the evidence using domain records rather than
 * importing the aggregate save type back into it. */
export type JourneyEvidence = RestorationProjects & {
  farm: FarmSave;
  garden: GardenSave;
  cooking: CookingSave;
  home: HomeSave;
  photoAssignments?: readonly PhotoAssignmentId[];
  fishJournal: FishJournal;
  museumTrails?: TrailJournal;
  donations: readonly string[];
  finds: readonly string[];
};
export type JourneyStep = { title: string; instruction: string; done: boolean };

/** Journey recipes have genuine ingredient costs; the quick garden routes don't require long farm growth. */
const RECIPES: readonly RecipeId[] = [
  "tomato-salad",
  "garden-salsa",
  "carrot-soup",
  "strawberry-tart",
];
const PHOTO_STOPS = [
  { id: "museum-archive", place: ROOMS.museum.name },
  { id: "pottery-studio", place: ROOMS.pottery.name },
  { id: "garden-rows", place: ROOMS.garden.name },
] as const;

/** The current real steps for a journey. Framed print names are supplied from
 * the existing device-local album; no photo data enters the cloud save. */
export function journeySteps(
  save: JourneyEvidence,
  id: JourneyId,
  framedPlaces: readonly string[] = [],
): JourneyStep[] {
  if (id === "garden-table") {
    const cooked = RECIPES.some(
      (recipe) => (save.cooking.records[recipe]?.best ?? 0) >= 50,
    );
    const ingredients =
      cooked || RECIPES.some((recipe) => canCook(save, recipe));
    return [
      {
        title: "Harvest your ingredients",
        instruction:
          "Visit Community Garden in Suburbia. Plant and water tomato and herbs for heirloom tomato salad (2 tomatoes, 1 herb), or tomato, pepper and herbs for garden salsa (1 tomato, 1 pepper, 2 herbs). Farm alternatives are carrot and corn soup (1 carrot, 1 corn, 1 herb) or strawberry tart (2 strawberries, 1 wheat).",
        done: ingredients,
      },
      {
        title: "Make a meal at home",
        instruction:
          "Return to your apartment and use the cooking station. Score 50 or more on one of those four recipes; the existing cooking prize and plated dish are your reward.",
        done: cooked,
      },
    ];
  }
  if (id === "second-life") {
    const projects = RESTORATION_IDS.map((project) => ({
      project,
      restoration: save[RESTORATION_PROJECTS[project].key],
    }));
    const bought = projects.some(
      ({ restoration }) => restoration !== undefined,
    );
    const restored = projects.some(
      ({ restoration }) => restoration?.stage === "finished",
    );
    const displayed = projects.some(({ project, restoration }) => {
      if (restoration?.stage !== "finished") return false;
      const piece =
        RESTORATION_PROJECTS[project].finishes[
          restoration.finish === "natural" ? 0 : 1
        ];
      return save.home.furniture.some((item) => item.id === piece);
    });
    return [
      {
        title: "Find an antique",
        instruction:
          "Go to Thrift Temple and open the restoration bench. Choose the drum bookcase table or vintage cabinet.",
        done: bought,
      },
      {
        title: "Restore it",
        instruction:
          "Clean, sand and choose natural or walnut finish at the bench. The completed piece goes into your furniture stash.",
        done: restored,
      },
      {
        title: "Display your work",
        instruction:
          "Go back to your apartment, open Decorate your apartment and place your restored furniture. Invite a friend to see it if you wish.",
        done: displayed,
      },
    ];
  }
  if (id === "photo-wall") {
    const assigned = PHOTO_STOPS.filter((stop) =>
      save.photoAssignments?.includes(stop.id),
    );
    return [
      {
        title: "Capture an assignment",
        instruction:
          "Visit Museo ng Little Manila, Clay Day or Community Garden. Use Menu → Take a photo while inside to complete its photo assignment.",
        done: assigned.length > 0,
      },
      {
        title: "Frame your photo",
        instruction:
          "In Collections → Album, frame the snapshot from the venue where you completed the assignment. It appears on your apartment wall. Prints stay on this device.",
        done: assigned.some((stop) => framedPlaces.includes(stop.place)),
      },
    ];
  }
  const landed = Object.values(save.fishJournal).some(
    (record) => Object.keys(record).length > 0,
  );
  const trailDone =
    (save.museumTrails?.steps.water ?? 0) >= MUSEUM_TRAILS.water.stops.length;
  const donated = eligibleMuseumItems(save).some(
    (item) => item.kind === "fish" && save.donations.includes(item.id),
  );
  return [
    {
      title: "Land a fish",
      instruction:
        "Cast at Starboard Marina, Sunny Acres Farm, Boardwalk or Larkspur Forest. Any landed species counts and goes into your fishing journal.",
      done: landed,
    },
    {
      title: "Complete the museum story",
      instruction:
        "Start From garden to sea at the museum field desk, visit the garden, aquarium and marina in order, then return to the museum. If you already landed a rare fish, you can instead donate its catch certificate there.",
      done: trailDone || donated,
    },
  ];
}

/** Unknown and duplicate journal ids never enter a saved profile. Explicit
 * abandonment (active null) is retained even before any journey is completed. */
export function cleanJourneyJournal(
  value: unknown,
): JourneyJournal | undefined {
  if (!isRecord(value)) return undefined;
  const completed = JOURNEY_IDS.filter(
    (id) => Array.isArray(value.completed) && value.completed.includes(id),
  );
  const active =
    isOneOf(JOURNEY_IDS, value.active) && !completed.includes(value.active)
      ? value.active
      : null;
  const started = JOURNEY_IDS.filter(
    (id) =>
      id === active ||
      completed.includes(id) ||
      (Array.isArray(value.started) && value.started.includes(id)),
  );
  return active || completed.length || started.length || value.active === null
    ? { active, completed, started }
    : undefined;
}

/** Keep the primary selection (including abandonment) and merge permanent
 * completion markers from the same player's other save. */
export function mergeJourneyJournals(
  primary?: JourneyJournal,
  other?: JourneyJournal,
): JourneyJournal | undefined {
  if (!primary) return other;
  if (!other) return primary;
  const completed = JOURNEY_IDS.filter(
    (id) => primary.completed.includes(id) || other.completed.includes(id),
  );
  const active =
    primary.active && !completed.includes(primary.active)
      ? primary.active
      : null;
  const started = JOURNEY_IDS.filter(
    (id) =>
      id === primary.active ||
      id === other.active ||
      completed.includes(id) ||
      primary.started.includes(id) ||
      other.started.includes(id),
  );
  return active === primary.active &&
    completed.length === primary.completed.length &&
    started.length === primary.started.length
    ? primary
    : { active, completed, started };
}

type WithJourney = JourneyEvidence & { hobbyJourneys?: JourneyJournal };

/** Selecting another journey or null leaves every underlying activity intact. */
export function selectJourney<T extends WithJourney>(
  save: T,
  active: JourneyId | null,
): T {
  const completed = save.hobbyJourneys?.completed ?? [];
  if (
    (active && completed.includes(active)) ||
    (save.hobbyJourneys?.active ?? null) === active
  )
    return save;
  const started = JOURNEY_IDS.filter(
    (id) =>
      id === active ||
      completed.includes(id) ||
      save.hobbyJourneys?.started.includes(id),
  );
  return { ...save, hobbyJourneys: { active, completed, started } };
}

/** Finish a selected journey only after the real step evidence exists. There
 * is no extra currency or XP claim; the original activity already paid it. */
export function finishJourney<T extends WithJourney>(
  save: T,
  framedPlaces: readonly string[],
): T {
  const journal = save.hobbyJourneys;
  const active = journal?.active;
  if (
    !journal ||
    !active ||
    !journeySteps(save, active, framedPlaces).every((step) => step.done)
  )
    return save;
  const completed = JOURNEY_IDS.filter(
    (id) => id === active || journal.completed.includes(id),
  );
  return { ...save, hobbyJourneys: { ...journal, active: null, completed } };
}
