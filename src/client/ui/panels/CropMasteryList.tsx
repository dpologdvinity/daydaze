// The shared crop journal: harvest milestones and rare varieties from the
// actual farm/garden saves, shown at the venues and in Collections.
import type { CropMastery } from "../../../game/hobbies/cropMastery.ts";
import { CROP_MILESTONES } from "../../../game/progression/hobbyMilestones.ts";
import type { JSX } from "react";

export function CropMasteryList<T extends string>({
  ids,
  crops,
  mastery,
}: {
  ids: readonly T[];
  crops: Record<T, { name: string; rareName: string }>;
  mastery: CropMastery<T>;
}): JSX.Element {
  return (
    <div>
      <p className="game-call">
        Harvest 1, 5 and 15 times per crop for 20, 40 and 80 Hustle XP. A first
        rare variety earns 50 XP. Rare chance: 10% per planting.
      </p>
      <ul className="closet-sets" aria-label="Crop mastery">
        {ids.map((id) => {
          const crop = crops[id];
          const record = mastery[id];
          const harvests = record?.harvests ?? 0;
          const rare = record?.rare ?? 0;
          return (
            <li key={id}>
              <strong>{crop.name}</strong>
              <span>
                {harvests} {harvests === 1 ? "harvest" : "harvests"}
              </span>
              <span className="set-done">
                {
                  CROP_MILESTONES.filter((milestone) =>
                    milestone.id === "rare"
                      ? rare > 0
                      : harvests >= milestone.harvests,
                  ).length
                }
                /4 milestones
              </span>
              <small>
                {crop.rareName} · {rare > 0 ? `${rare} found` : "Undiscovered"}
              </small>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
