// Which shop's counter is open: a clerk's tap opens it and the shop panel
// closes it. Read by `../panels/ShopPanel.tsx` (via the gate in
// `../hud/Overlay.tsx`); `openShop` is called from the dock, the Mirror and shop rooms such as the salon.
import type { ServiceId } from "../../../game/city/crowd/schedules.ts";
import type { ShopId } from "../../../game/economy/shop.ts";
import { createStore } from "../../rooms/shared/store.ts";

/** Which shop's counter is open: a clerk's tap opens it, the panel closes it. */
export const shopRequest = createStore<{
  /** The open shop's id, or null while closed. */
  open: ShopId | null;
  /** The counter's title. */
  name: string;
  /** The opening-hours service the clerk follows, or null for always open. */
  service: ServiceId | null;
}>({
  open: null,
  name: "",
  service: null,
});

/** Open a shop counter; `service` ties it to the clerk's opening hours. */
export function openShop(
  open: ShopId,
  name: string,
  service: ServiceId | null = null,
) {
  shopRequest.set({ open, name, service });
}

/** Reset to the closed state. */
export function closeShop() {
  shopRequest.set({ open: null, name: "", service: null });
}
