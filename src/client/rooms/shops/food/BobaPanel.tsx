// The boba bar shift panel: the shared order panel bound to the BOBA menu. The
// order session is module-level, so a shift survives the panel closing and
// reopening. Lazy-loaded by ui/panels/RoomPanels.tsx while the player is at the counter in
// ./BobaMatchaCafe.tsx; the rules are src/game/economy/orders.ts and the
// menu src/game/venues/dining/boba.ts.

import type { JSX } from "react";
import { BOBA } from "../../../../game/venues/dining/boba.ts";
import { createOrderSession } from "../../shared/orderSession.ts";
import { OrderPanel } from "../../shared/OrderPanel.tsx";

/** The module-level shift (station BOBA, prize game "boba", paying venue "boba-matcha"). */
const session = createOrderSession(BOBA, "boba", "boba-matcha");

/** The boba bar: read the ticket, build the cup, hand it over. */
export function BobaPanel(): JSX.Element {
  return (
    <OrderPanel
      session={session}
      title="Boba bar"
      intro="Work the boba bar: eight tickets, tea, milk, toppings, ice. Tips for speed."
      startLabel="Shake some boba"
    />
  );
}
