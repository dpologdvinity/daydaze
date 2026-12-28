// Which shop's counter is open: a clerk's tap opens it and the shop panel
// closes it.
import type { ServiceId } from "../../../game/city/crowd/schedules.ts";
import type { ShopId } from "../../../game/economy/shop.ts";
import { createStore } from "../../rooms/shared/store.ts";

/** Which shop's counter is open: a clerk's tap opens it, the panel closes it. */
export const shopRequest = createStore<{
  open: ShopId | null;
  name: string;
  service: ServiceId | null;
}>({
  open: null,
  name: "",
  service: null,
});

export function openShop(
  open: ShopId,
  name: string,
  service: ServiceId | null = null,
) {
  shopRequest.set({ open, name, service });
}

export function closeShop() {
  shopRequest.set({ open: null, name: "", service: null });
}
