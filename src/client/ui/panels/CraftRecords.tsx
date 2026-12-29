// Permanent mastery and keepsake ownership, shared by the Collections "Crafts"
// page and the Clay Day (pottery) room. Display only; the record rules are in
// `src/game/hobbies/crafting.ts`.
import type { JSX } from "react";
import {
  CRAFT_IDS,
  CRAFT_RECIPES,
  type CraftSave,
} from "../../../game/hobbies/crafting.ts";

/**
 * One row per craft: keepsakes owned, pieces made, best quality percent and
 * mastery progress. Mastered means 5+ made with a best of 95% or more (the
 * progress shows made/5, capped at 5); a craft with no record yet reads
 * "Undiscovered". The 5 and 95 thresholds are defined only here; no rule
 * in `src/game/hobbies/crafting.ts` or the milestones awards or checks "Mastered".
 */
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
