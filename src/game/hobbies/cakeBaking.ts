// Solo bakery commissions: two timed kitchen stages and a customizable cake
// design. The resulting completed recipe uses the ordinary pantry receipt and
// cooking prize transaction instead of granting a separate commission payout.
import {
  CAKE_OPTIONS,
  cleanCakeDesign,
  type CakeDesign,
  type CakeRecipeId,
} from "./cakeDesign.ts";
import {
  beginRecipe,
  canCook,
  RECIPES,
  type CookingRun,
  type CookingSave,
} from "./cooking.ts";
import type { FarmSave } from "../venues/outdoors/farm.ts";
import type { GardenSave } from "../venues/outdoors/garden.ts";
import { typedKeys } from "../core/typed.ts";

export const CAKE_ORDERS: Record<
  CakeRecipeId,
  { title: string; design: CakeDesign }
> = {
  "cake-berry": {
    title: "Berry celebration",
    design: {
      shape: "heart",
      frosting: "berry",
      piping: "rosettes",
      topping: "strawberries",
      layers: "two",
    },
  },
  "cake-carrot": {
    title: "Afternoon tea",
    design: {
      shape: "square",
      frosting: "cocoa",
      piping: "swirls",
      topping: "chocolate curls",
      layers: "three",
    },
  },
  "cake-golden": {
    title: "Golden garden party",
    design: {
      shape: "round",
      frosting: "ube",
      piping: "pearls",
      topping: "gold stars",
      layers: "two",
    },
  },
};

type TimedStage = "mix" | "bake";
export type CakeRun = {
  receipt: CookingRun;
  recipe: CakeRecipeId;
  stage: TimedStage | "decorate";
  startedAt: number;
  mixed: boolean;
  baked: boolean;
};

/** Wide timing windows are deliberate: a short skill challenge, not a reflex wall. */
export function timingWindow(stage: TimedStage): { min: number; max: number } {
  return stage === "mix" ? { min: 1000, max: 3000 } : { min: 1800, max: 4500 };
}

type CakePantry = { farm: FarmSave; garden: GardenSave; cooking: CookingSave };

export function startCake(
  save: CakePantry,
  recipe: CakeRecipeId,
  id: string,
  now: number,
): CakeRun | null {
  if (!Number.isFinite(now) || !canCook(save, recipe)) return null;
  return {
    receipt: beginRecipe(save.cooking, recipe, id),
    recipe,
    stage: "mix",
    startedAt: now,
    mixed: false,
    baked: false,
  };
}

/** A click observed in a previous stage cannot advance the new stage. Missing
 * the window records a mistake and continues; the player can still decorate. */
export function advanceCake(
  run: CakeRun,
  stage: TimedStage,
  now: number,
): CakeRun {
  if (run.stage !== stage || !Number.isFinite(now)) return run;
  const elapsed = now - run.startedAt;
  const { min, max } = timingWindow(stage);
  const good = elapsed >= min && elapsed <= max;
  return stage === "mix"
    ? { ...run, stage: "bake", startedAt: now, mixed: good }
    : { ...run, stage: "decorate", startedAt: now, baked: good };
}

/** Number of the five design choices that exactly match the themed request. */
export function cakeMatch(recipe: CakeRecipeId, design: CakeDesign): number {
  const wanted = CAKE_ORDERS[recipe].design;
  return typedKeys(CAKE_OPTIONS).filter((key) => wanted[key] === design[key])
    .length;
}

/** Four 25-point components fit the existing cooking prize grades: two timed
 * stages, the requested shape/layers and the requested exterior decoration. */
export function finishCake(run: CakeRun, draft: unknown): CookingRun | null {
  const design = cleanCakeDesign(draft);
  if (run.stage !== "decorate" || !design) return null;
  const wanted = CAKE_ORDERS[run.recipe].design;
  const structure =
    design.shape === wanted.shape && design.layers === wanted.layers;
  const decoration =
    design.frosting === wanted.frosting &&
    design.piping === wanted.piping &&
    design.topping === wanted.topping;
  return {
    ...run.receipt,
    step: RECIPES[run.recipe].steps.length,
    score:
      25 *
      (Number(run.mixed) +
        Number(run.baked) +
        Number(structure) +
        Number(decoration)),
    design,
  };
}
