// Which weed counter the player stands at (a gas-station mart's, or the street
// dealer's corner), shared by the scene (which measures it) and the overlay's
// shop panel. `name` is empty when none.
import type { Shop } from "../../game/economy/inventory.ts";
import { createStore } from "../rooms/shared/store.ts";

// Initial value: no counter. `shop` keeps a harmless default while `name` is empty.
const none: { name: string; shop: Shop } = { name: "", shop: "gas" };

/** Written by `MartWatch`, read by `GasMartPanel`; `shop` picks the price list (gas-station hemp or the dealer's strains). */
export const martNear = createStore(none);

/** The street dealer's counter name (a gas station's is its own name). */
export const DEALER_NAME = "Street dealer";
