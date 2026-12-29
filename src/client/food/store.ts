// The food the local doll holds, the delivery orders in flight, the hunger and
// thirst needs, and the one-line toast announcing them. In memory only, like
// the buzz: a reload empties the tray and cancels the couriers. Dishes and
// venues are in `src/game/food/`; the phone app that orders is `../ui/phone/`.
// Importing this module also wires the soft-drink, drink and dose toast
// listeners on `../effects/` (see the bottom of the file).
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

/** The whole food state; replaced (never mutated) on every change. */
export type FoodState = {
  /** The item in her hands, or null. */
  held: MenuItem | null;
  /** Deliveries still on the way; a courier lands once `isDelivered` is true. */
  orders: readonly Order[];
  /** The courier's last news, read by the live region, or null. */
  toast: string | null;
  /** Each new announcement gets a full display period, even if text repeats. */
  toastId: number;
  /** Hunger and thirst, stepped by `tickNeeds`. */
  needs: Needs;
};

// The one local food state (module-level on purpose: one local player).
let state: FoodState = {
  held: null,
  orders: [],
  toast: null,
  toastId: 0,
  needs: freshNeeds(),
};
const listeners = new Set<() => void>();

/** Swaps in `next` and notifies listeners. `announce` bumps `toastId` so a new
 * announcement shows for a full period even when the text repeats. */
function set(next: FoodState, announce = false): void {
  state = announce ? { ...next, toastId: state.toastId + 1 } : next;
  for (const listen of listeners) listen();
}

/** The current state; compare by identity to detect a change. */
export function getFoodState(): FoodState {
  return state;
}

/** Subscribes to every state change; returns the unsubscribe. */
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

/** Eats or sips the held item and empties the tray; 18+ alcohol raises the buzz
 * (at 13+ an alcoholic item gives a mocktail toast and no buzz). */
export function eatHeld(): void {
  const held = state.held;
  if (!held) return;
  if (held.alcohol) drink(held.alcohol);
  else consumeFood(held.kind);
  set({ ...state, held: null });
}

/** Shared by held food, quick snacks/water, street food and vending drinks.
 * Gives the existing food/hangover relief (it does not sober her up), eases the
 * matching need and restores player energy (0.25 for food, 0.15 for a drink);
 * never changes the high meter. A toast shows only when she was peckish or
 * high. */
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

/** Moves hunger and thirst on by `seconds`; the high speeds them up (18+ only).
 * Called on the food HUD's timer, not inside the rendering loop. Notifies only
 * when a need actually changed. */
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

/** Lands every due courier at time `now`: the item goes in the doll's hands
 * (the last due order wins if several land together), with a toast. Orders for
 * items that no longer exist are dropped silently. */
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

/** Hides the toast line; does nothing if none shows. */
export function clearToast(): void {
  if (state.toast !== null) set({ ...state, toast: null });
}

/** Empties the tray, the orders and the toast and refreshes the needs (keeps
 * `toastId` rising so the next announcement still counts as new). */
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
// How many mocktails have been served; indexes MOCKTAILS round-robin.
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
// Wire the effects modules to this store's toast: a soft drink toasts a
// mocktail, a dose toasts its hint, and an 18+ drink may toast a molly hint.
setSoftDrinkListener(sipMocktail);
setDoseToastListener(showToast);
setDrinkListener(() => {
  if (allows(activeTier(), "drugs")) {
    const hint = drinkMollyHint(hasMolly());
    if (hint) showToast(hint);
  }
});
