// The Espresso Lab barista shift panel: the shared order panel bound to the
// ESPRESSO menu. The order session is module-level, so a shift survives the
// panel closing and reopening.

import { useEffect, type JSX } from "react";
import { createEspressoAudioController } from "../../../../audio/espressoSound.ts";
import { ESPRESSO } from "../../../../game/venues/dining/barista.ts";
import { createOrderSession } from "../../shared/orderSession.ts";
import { OrderPanel } from "../../shared/OrderPanel.tsx";

const audio = createEspressoAudioController();
const session = createOrderSession(
  ESPRESSO,
  "barista",
  "espresso-lab",
  undefined,
  audio,
);

/** The barista station: read the ticket, build the drink, hand it over. */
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
