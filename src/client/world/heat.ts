// The player's shared wanted state and the HUD's discrete pursuit status.
import {
  NOT_WANTED,
  arrest,
  addHeat,
  commitCrime,
  starsOf,
  stepWanted,
  type CrimeKind,
  type WantedState,
} from "../../game/wanted/wanted.ts";
import {
  courierDeliveryHeat,
  courierHeatFloor,
} from "../../game/city/events/courier.ts";
import { alarmHeat } from "../../game/heist/stealth.ts";
import { courierDesk } from "../city/events/courierDesk.ts";
import type { JailSave } from "../../game/jail/jail.ts";
import { createStore } from "../rooms/shared/store.ts";

/** The player's wanted state; mutated only through the helpers below. */
export const heat: { state: WantedState } = { state: NOT_WANTED };

/** Star count and police line-of-sight for the HUD; set only on change. */
export const wantedHud = createStore({
  stars: 0,
  inSight: false,
});

/** App registers a handler that jails the player; returns true on success. */
export const arrestDesk: {
  onCapture: ((jail: JailSave) => boolean) | null;
} = { onCapture: null };

/** Push stars/inSight to the HUD store, skipping no-op writes. */
function publish(inSight: boolean): void {
  const stars = starsOf(heat.state);
  const previous = wantedHud.get();
  if (stars !== previous.stars || inSight !== previous.inSight)
    wantedHud.set({ stars, inSight });
}

/** Record a crime and raise heat. */
export function crime(kind: CrimeKind): void {
  heat.state = commitCrime(heat.state, kind).state;
  publish(wantedHud.get().inSight);
}

/** Add raw heat (e.g. from a vehicle crash). */
export function crashHeat(amount: number): void {
  heat.state = addHeat(heat.state, amount);
  publish(wantedHud.get().inSight);
}

/** Advance the wanted decay by `dtMs`; a courier run keeps a heat floor. */
export function tickHeat(dtMs: number, inSight: boolean): void {
  heat.state = stepWanted(heat.state, dtMs, { inSight, hiding: false }).state;
  if (courierDesk.get().run) heat.state = courierHeatFloor(heat.state);
  publish(inSight);
}

/** Drop to not-wanted (after a jail sentence starts or a reset). */
export function clearHeat(): void {
  heat.state = NOT_WANTED;
  publish(false);
}

/** Police catch the player: jail them and clear heat if App accepted it. */
export function captureWanted(now: number): void {
  const { jail } = arrest(heat.state, now);
  if (jail.endsAt !== null && arrestDesk.onCapture?.(jail)) clearHeat();
}

/** Raise heat to the courier-run floor. */
export function courierHeat(): void {
  heat.state = courierHeatFloor(heat.state);
  publish(wantedHud.get().inSight);
}

/** Ease heat after a successful courier delivery. */
export function lowerCourierHeat(): void {
  heat.state = courierDeliveryHeat(heat.state);
  publish(wantedHud.get().inSight);
}

/** Raise wanted heat to at least `minStars` when a venue heist alarm trips. */
export function heistAlarmHeat(minStars = 3): void {
  heat.state = alarmHeat(heat.state, minStars);
  publish(wantedHud.get().inSight);
}
