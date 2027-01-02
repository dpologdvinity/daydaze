// The pet's permanent records, shared by the zoo and the Collections "Pets"
// page. The care/show panels additionally offer the earned portrait styles.
import type { JSX } from "react";
import type { PetAccessory } from "../../../game/hobbies/petAccessories.ts";
import { PetPortraitCard } from "./PetPortraitCard.tsx";
import type { PetSave } from "../../../game/venues/outdoors/pet.ts";
import {
  petRibbon,
  TRICKS,
  TRICK_LABEL,
} from "../../../game/hobbies/petTraining.ts";

/**
 * Bond (shown out of 100), per-trick skill (out of 10), shows entered and the
 * best ribbon. Read-only: training itself happens in
 * src/game/hobbies/petTraining.ts.
 */
export function PetTrainingRecord({
  pet,
  onEquip,
}: {
  pet: PetSave;
  onEquip?: (id: PetAccessory | null) => void;
}): JSX.Element {
  const { training } = pet;
  return (
    <div aria-label={pet.name + "'s training records"}>
      <p className="game-score">
        <span>Bond</span>
        <span>{training.bond} / 100</span>
      </p>
      <ul aria-label="Trick mastery">
        {TRICKS.map((trick) => (
          <li key={trick}>
            {TRICK_LABEL[trick]} {training.skills[trick]} / 10
          </li>
        ))}
      </ul>
      <p>
        Shows completed: {training.shows} ·{" "}
        {training.shows > 0
          ? `Best ribbon: ${petRibbon(training.bestShow)} (${training.bestShow} / 100)`
          : "Enter a show to earn a ribbon."}
      </p>
      <PetPortraitCard pet={pet} {...(onEquip ? { onEquip } : {})} />
    </div>
  );
}
