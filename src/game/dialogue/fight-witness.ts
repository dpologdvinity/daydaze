// Reuse existing handwritten pedestrian and club-dancer lines verbatim for
// witnesses of a fight, with the traffic-specific references excluded.
import { pedestrianBank } from "./pedestrian.ts";
import type { RoleBank } from "./types.ts";

export const fightWitnessBank: RoleBank = {
  "greeting-first": pedestrianBank["greeting-first"] ?? [],
  tapped: pedestrianBank.tapped ?? [],
  idle: pedestrianBank.idle ?? [],
  goodbye: pedestrianBank.goodbye ?? [],
  "action-saw-fight": [
    ...(pedestrianBank["action-saw-hit"] ?? []).filter((_, i) =>
      [0, 1, 2, 3, 5, 6, 7, 10].includes(i),
    ),
    // These two existing club-dancer lines apply to a sporting crowd too.
    "Sure, but first, did you see that last move? Wild.",
    "Look at you go! The crowd's cheering, I can feel it.",
  ],
};
