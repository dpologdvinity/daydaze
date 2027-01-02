// Bounded cake decoration presets shared by baking, receipt validation and the
// client preview. Only these original presets can enter a saved recipe.
import { isOneOf, isRecord } from "../core/typed.ts";

export const CAKE_RECIPE_IDS = [
  "cake-berry",
  "cake-carrot",
  "cake-golden",
] as const;
export type CakeRecipeId = (typeof CAKE_RECIPE_IDS)[number];
export const isCakeRecipeId = (id: unknown): id is CakeRecipeId =>
  isOneOf(CAKE_RECIPE_IDS, id);

export const CAKE_OPTIONS = {
  shape: ["round", "square", "heart"],
  frosting: ["vanilla", "berry", "ube", "cocoa"],
  piping: ["pearls", "rosettes", "swirls"],
  topping: ["strawberries", "gold stars", "chocolate curls", "none"],
  layers: ["one", "two", "three"],
} as const;
export type CakeDesign = {
  [K in keyof typeof CAKE_OPTIONS]: (typeof CAKE_OPTIONS)[K][number];
};

export const DEFAULT_CAKE_DESIGN: CakeDesign = {
  shape: "round",
  frosting: "vanilla",
  piping: "pearls",
  topping: "none",
  layers: "one",
};

/** Clean each bounded field and discard any unrecognized properties. */
export function cleanCakeDesign(value: unknown): CakeDesign | undefined {
  if (!isRecord(value)) return undefined;
  const { shape, frosting, piping, topping, layers } = value;
  if (
    !isOneOf(CAKE_OPTIONS.shape, shape) ||
    !isOneOf(CAKE_OPTIONS.frosting, frosting) ||
    !isOneOf(CAKE_OPTIONS.piping, piping) ||
    !isOneOf(CAKE_OPTIONS.topping, topping) ||
    !isOneOf(CAKE_OPTIONS.layers, layers)
  )
    return undefined;
  return { shape, frosting, piping, topping, layers };
}

export function describeCake(design: CakeDesign): string {
  return `${design.shape} · ${design.layers} layer${design.layers === "one" ? "" : "s"} · ${design.frosting} frosting · ${design.piping} · ${design.topping === "none" ? "no toppings" : design.topping}`;
}
