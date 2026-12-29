// Reuse existing handwritten pedestrian and club-dancer lines verbatim for
// witnesses of a fight, with the traffic-specific references excluded.
// Place in repo: registered as the `fight-witness` role in index.ts; the
// bystander NPCs react with `action-saw-fight` when a brawl or match happens.
import { pedestrianBank } from "./pedestrian.ts";
import type { RoleBank } from "./types.ts";

// Bank for the fight-witness role. Everything is borrowed by reference from
// other banks, so it carries no new writing. The index list picks which
// pedestrian `action-saw-hit` lines (by position, so reordering that bank
// changes this one; indices past the end of that bank are ignored) read
// naturally for a fight.
export const fightWitnessBank: RoleBank = {
  "greeting-first": pedestrianBank["greeting-first"],
  tapped: pedestrianBank.tapped,
  idle: pedestrianBank.idle,
  goodbye: pedestrianBank.goodbye,
  "action-saw-fight": [
    ...pedestrianBank["action-saw-hit"].filter((_, i) =>
      [0, 1, 2, 3, 5, 6, 7, 10].includes(i),
    ),
    // These two existing club-dancer lines apply to a sporting crowd too.
    "Sure, but first, did you see that last move? Wild.",
    "Look at you go! The crowd's cheering, I can feel it.",
  ],
};
