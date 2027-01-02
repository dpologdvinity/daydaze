// The unified collection book page. Existing detail pages and their actions
// remain available; this view helps players plan discoveries across hobbies.
import { useState } from "react";
import {
  CATALOG_CATEGORIES,
  catalogEntries,
  catalogGoals,
} from "../../../game/economy/collectionCatalog.ts";
import { ADULT_OK } from "../../adult.ts";

type State = Parameters<typeof catalogEntries>[0];

/** Browse a category, inspect an item's acquisition details, and claim an
 * eligible collection goal using the existing save mutation callback. */
export function CollectionCatalog({
  state,
  claimed,
  guestRewards,
  onClaim,
  onHobbyClaim,
}: {
  state: State;
  claimed: readonly string[];
  guestRewards: boolean;
  onClaim: (id: string) => void;
  onHobbyClaim: (id: string) => void;
}) {
  const [category, setCategory] =
    useState<(typeof CATALOG_CATEGORIES)[number]>("City finds");
  const [missingOnly, setMissingOnly] = useState(false);
  const entries = catalogEntries(state, ADULT_OK);
  const categoryEntries = entries.filter(
    (entry) => entry.category === category,
  );
  const discovered = categoryEntries.filter(
    (entry) => entry.provenance !== null,
  ).length;
  const visible = missingOnly
    ? categoryEntries.filter((entry) => entry.provenance === null)
    : categoryEntries;
  return (
    <div className="collections-page">
      <h3>Collection goals</h3>
      <ul className="closet-sets" aria-label="Collection goals">
        {catalogGoals(state).map((goal) => {
          const paid = claimed.includes(goal.id);
          return (
            <li key={goal.id}>
              <strong>{goal.label}</strong>
              <small>
                {goal.owned}/{goal.total}
                {!goal.hobby || guestRewards ? ` · ${goal.reward} coins` : ""}
              </small>
              {paid || (goal.hobby && !guestRewards && goal.complete) ? (
                <span className="set-done">
                  {paid ? "Claimed ★" : "Completed ★"}
                </span>
              ) : goal.hobby && !guestRewards ? (
                <span>Keep collecting</span>
              ) : (
                <button
                  type="button"
                  disabled={!goal.complete}
                  onClick={() =>
                    goal.hobby ? onHobbyClaim(goal.id) : onClaim(goal.id)
                  }
                >
                  {goal.complete ? "Claim" : "Keep collecting"}
                </button>
              )}
            </li>
          );
        })}
      </ul>
      <h3>Discovery catalog</h3>
      <div
        className="collections-tabs"
        role="group"
        aria-label="Collection categories"
      >
        {CATALOG_CATEGORIES.map((name) => (
          <button
            type="button"
            key={name}
            aria-pressed={category === name}
            aria-label={`Browse ${name}`}
            onClick={() => setCategory(name)}
          >
            {name}
          </button>
        ))}
      </div>
      <p>
        {discovered} / {categoryEntries.length} discovered
      </p>
      <label>
        <input
          type="checkbox"
          checked={missingOnly}
          onChange={(event) => setMissingOnly(event.target.checked)}
        />{" "}
        Missing items only
      </label>
      <ul className="closet-sets" aria-label={`${category} catalog`}>
        {visible.map((entry) => (
          <li key={entry.id}>
            <details>
              <summary>
                <strong>{entry.label}</strong>{" "}
                <span
                  className={entry.provenance === null ? undefined : "set-done"}
                >
                  {entry.provenance ?? "Undiscovered"}
                </span>
              </summary>
              <div>
                <small>
                  {entry.source} · {entry.method} · {entry.rarity}
                </small>
                <p>{entry.criteria}</p>
                <p>{entry.hint}</p>
              </div>
            </details>
          </li>
        ))}
      </ul>
      {visible.length === 0 && <p>Nothing missing in this category.</p>}
    </div>
  );
}
