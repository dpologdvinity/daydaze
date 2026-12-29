// Permanent mastery and keepsake ownership, shared by Collections and Clay Day.
import type { JSX } from "react";
import {
  CRAFT_IDS,
  CRAFT_RECIPES,
  type CraftSave,
} from "../../../game/hobbies/crafting.ts";

// One row per craft: keepsakes owned, pieces made, best quality percent and
// mastery progress. Mastered means 5+ made with a best of 95% or more; a
// craft with no record yet reads "Undiscovered".
export function CraftRecords({ crafts }: { crafts: CraftSave }): JSX.Element {
  return (
    <ul className="craft-records" aria-label="Craft mastery">
      {CRAFT_IDS.map((id) => {
        const record = crafts.records[id];
        return (
          <li key={id}>
            <strong>{CRAFT_RECIPES[id].title}</strong>
            <span>
              {record
                ? `${record.owned} kept · ${record.crafted} made · Best ${record.best}% · ${record.crafted >= 5 && record.best >= 95 ? "Mastered" : `${Math.min(5, record.crafted)}/5 mastery`}`
                : "Undiscovered"}
            </span>
          </li>
        );
      })}
    </ul>
  );
}
