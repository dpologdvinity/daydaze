// The food the local doll holds, and the delivery orders in flight. In memory
// only, like the buzz: a reload empties the tray and cancels the couriers.
import {
  isDelivered,
  placeOrder,
  type Order,
} from "../../game/food/delivery.ts";
import { menuItemById, type MenuItem } from "../../game/food/venues.ts";
import {
  drink,
  relieve,
  setDrinkListener,
  setSoftDrinkListener,
} from "../effects/drunk.ts";
import { activeTier, allows } from "../../game/core/age.ts";
import { drinkMollyHint, FELT } from "../../game/effects/substances.ts";
import {
  freshNeeds,
  NEED_PECKISH,
  satisfyNeed,
  stepNeeds,
  type Needs,
} from "../../game/food/needs.ts";
import { getMeters, hasMolly, setDoseToastListener } from "../effects/high.ts";
import { coldDesk } from "../world/cold.ts";
import { restorePlayerEnergy } from "../world/stamina.ts";

export type FoodState = {
  held: MenuItem | null;
  orders: readonly Order[];
  /** The courier's last news, read by the live region, or null. */
  toast: string | null;
  /** Each new announcement gets a full display period, even if text repeats. */
  toastId: number;
  needs: Needs;
};

let state: FoodState = {
  held: null,
  orders: [],
  toast: null,
  toastId: 0,
  needs: freshNeeds(),
};
const listeners = new Set<() => void>();

function set(next: FoodState, announce = false): void {
  state = announce ? { ...next, toastId: state.toastId + 1 } : next;
  for (const listen of listeners) listen();
}

export function getFoodState(): FoodState {
  return state;
}

export function onFoodChange(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Hands the doll a menu item to hold; a held item is replaced. */
export function holdItem(item: MenuItem): void {
  set({ ...state, held: item, toast: null });
}

/** Eats or sips the held item and empties the tray; 18+ alcohol raises the buzz. */
export function eatHeld(): void {
  const held = state.held;
  if (!held) return;
  if (held.alcohol) drink(held.alcohol);
  else consumeFood(held.kind);
  set({ ...state, held: null });
}

/** Shared by held food, quick snacks/water, street food and vending drinks.
 * Keeps the existing food/hangover relief and eases the matching need; never
 * changes the high meter. */
export function consumeFood(kind: "food" | "drink"): void {
  relieve(kind);
  if (kind === "drink") coldDesk.onDrink?.();
  if (kind === "food" && Date.now() < coldDesk.contaminatedFoodUntil) {
    coldDesk.contaminatedFoodUntil = 0;
    coldDesk.onFoodExposed?.(coldDesk.contaminatedSeverity);
  }
  const need = kind === "food" ? state.needs.hunger : state.needs.thirst;
  const weedy = weedFelt();
  // a quiet meal says nothing; a hungry or high one gets a line
  const feelsBetter = (weedy && need > 0) || need >= NEED_PECKISH;
  const nextNeeds = satisfyNeed(state.needs, kind);
  restorePlayerEnergy(kind === "food" ? 0.25 : 0.15, nextNeeds);
  set(
    {
      ...state,
      needs: nextNeeds,
      toast: feelsBetter
        ? weedy
          ? kind === "food"
            ? "That snack really hit the spot."
            : "A cool drink feels extra refreshing."
          : kind === "food"
            ? "That really hit the spot."
            : "Ahh, that was exactly what you needed."
        : state.toast,
    },
    feelsBetter,
  );
}

/** True while an adult's weed high is felt (never at 13+). */
export function weedFelt(): boolean {
  return allows(activeTier(), "drugs") && getMeters().high.level >= FELT;
}

/** Called on the food HUD's timer, not inside the rendering loop. */
export function tickNeeds(seconds: number): void {
  const needs = stepNeeds(
    state.needs,
    getMeters().high.level,
    seconds,
    allows(activeTier(), "drugs"),
  );
  if (
    needs.hunger !== state.needs.hunger ||
    needs.thirst !== state.needs.thirst
  )
    set({ ...state, needs });
}

/** Shows `text` in the toast line (a hint, not courier news). */
export function showToast(text: string): void {
  set({ ...state, toast: text }, true);
}

/** Enqueues a pre-validated delivery order. */
export function queueOrder(order: Order): void {
  set({ ...state, orders: [...state.orders, order] });
}

/** Places an order for a menu item; returns true when queued, false if unknown. */
export function orderItem(itemId: string, now: number): boolean {
  const order = placeOrder(itemId, now);
  if (!order) return false;
  queueOrder(order);
  return true;
}

/** Lands every due courier: the item goes in the doll's hands, with a toast. */
export function tickDeliveries(now: number): void {
  const due = state.orders.filter((order) => isDelivered(order, now));
  if (due.length === 0) return;
  let held = state.held;
  let toast = state.toast;
  let received = false;
  for (const order of due) {
    const found = menuItemById(order.itemId);
    if (!found) continue;
    received = true;
    held = found.item;
    toast = `The courier dropped off ${found.item.name}.`;
  }
  set(
    {
      ...state,
      held,
      toast,
      orders: state.orders.filter((order) => !due.includes(order)),
    },
    received,
  );
}

export function clearToast(): void {
  if (state.toast !== null) set({ ...state, toast: null });
}

export function resetFood(): void {
  set({
    held: null,
    orders: [],
    toast: null,
    toastId: state.toastId,
    needs: freshNeeds(),
  });
}

// Mocktail names a 13+ player is served, in turn.
const MOCKTAILS = [
  "a Starlight Fizz",
  "a Violet Lemonade",
  "a Sunset Berry Fizz, zero percent",
  "a Mango Mint Cooler",
  "a Cherry Cream Soda",
] as const;
let served = 0;

/** A 13+ bar's drink: a mocktail toast (no buzz). */
export function sipMocktail(): void {
  set(
    {
      ...state,
      toast: `You sip ${MOCKTAILS[served++ % MOCKTAILS.length]}.`,
    },
    true,
  );
}
setSoftDrinkListener(sipMocktail);
setDoseToastListener(showToast);
setDrinkListener(() => {
  if (allows(activeTier(), "drugs")) {
    const hint = drinkMollyHint(hasMolly());
    if (hint) showToast(hint);
  }
});
