// The Espresso Lab barista shift panel: the shared order panel bound to the
// ESPRESSO menu. The order session is module-level, so a shift survives the
// panel closing and reopening. Lazy-loaded by ui/panels/RoomPanels.tsx while the player is in
// ../EspressoLab.tsx; the shift rules are in src/game/economy/orders.ts and
// the shared panel in ../../shared/OrderPanel.tsx.

import { useEffect, type JSX } from "react";
import { createEspressoAudioController } from "../../../../audio/espressoSound.ts";
import { ESPRESSO } from "../../../../game/venues/dining/barista.ts";
import { createOrderSession } from "../../shared/orderSession.ts";
import { OrderPanel } from "../../shared/OrderPanel.tsx";

/** One shared audio controller: machine and grinder sounds for the shift. */
const audio = createEspressoAudioController();
/** The module-level shift (station, prize game, paying venue, no age gate, audio). */
const session = createOrderSession(
  ESPRESSO,
  "barista",
  "espresso-lab",
  undefined,
  audio,
);

/** The barista station: read the ticket, build the drink, hand it over. Stops the machine audio on unmount. */
export function BaristaPanel(): JSX.Element {
  useEffect(() => () => audio.stop(), []);
  return (
    <OrderPanel
      session={session}
      title="Barista station"
      intro="Take a shift behind the bar: eight tickets, tips for speed."
      startLabel="Start a shift"
    />
  );
}
