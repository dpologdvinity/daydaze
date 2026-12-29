// The city collection book groups the permanent catalog by neighborhood.
import { useState } from "react";
import {
  CITY_FINDS,
  findClue,
  FIND_DISTRICTS,
  FIND_SETS,
} from "../../../game/city/events/finds.ts";
import { typedKeys } from "../../../game/core/typed.ts";
import type { Neighborhood } from "../../../game/city/buildings/buildingTypes.ts";

// `found` and `donations` are item ids from the save. Shows set totals, then
// one district at a time; clues come from findClue() until an item is found.
export function CityFindJournal({
  found,
  donations,
}: {
  found: readonly string[];
  donations: readonly string[];
}) {
  const [district, setDistrict] = useState<Neighborhood>("downtown");
  const items = CITY_FINDS.filter((item) => item.district === district);
  return (
    <div className="collections-page city-find-journal">
      <h3>
        City finds · {found.length} / {CITY_FINDS.length}
      </h3>
      <div className="game-row" aria-label="Collectible sets">
        {typedKeys(FIND_SETS).map((set) => {
          const group = CITY_FINDS.filter((item) => item.set === set);
          return (
            <span key={set}>
              {set}: {group.filter((item) => found.includes(item.id)).length}/
              {group.length}
            </span>
          );
        })}
      </div>
      <div className="game-row" role="group" aria-label="Find districts">
        {typedKeys(FIND_DISTRICTS).map((id) => (
          <button
            type="button"
            key={id}
            aria-pressed={id === district}
            onClick={() => setDistrict(id)}
          >
            {FIND_DISTRICTS[id]}
          </button>
        ))}
      </div>
      <ul
        aria-label={`${FIND_DISTRICTS[district]} discoveries`}
        className="city-find-list"
      >
        {items.map((item) => (
          <li key={item.id}>
            <strong>{item.title}</strong>
            <span>
              {found.includes(item.id)
                ? donations.includes(`city:${item.id}`)
                  ? "Donated to the museum"
                  : "Found"
                : findClue(item)}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
