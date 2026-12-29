// The carried pouch: a toggle that opens the list of what she holds, with a
// "Use" button per item, plus the persistent named-strain collection. 18+ only.
// State and actions are in `./pouchDesk.ts`; rules in `src/game/economy/inventory.ts`.

import { Panel } from "../ui/kit/index.ts";
import { useState, type JSX } from "react";
import { activeTier } from "../../game/core/age.ts";
import {
  NAMED_STRAIN_IDS,
  NAMED_STRAINS,
} from "../../game/effects/substances.ts";
import { ITEMS, totalOf, usable } from "../../game/economy/inventory.ts";
import { pouchDesk, takeFromPouch } from "./pouchDesk.ts";

/** The pouch toggle and list. Shows nothing at 13+, or when the pouch and the
 * strain collection are both empty (`usable`). `open` is local, so the list
 * starts collapsed each time the panel mounts. */
export function PouchPanel(): JSX.Element | null {
  const { inventory, strainCollection, note } = pouchDesk.use();
  const [open, setOpen] = useState(false);
  if (!usable(activeTier(), inventory, strainCollection)) return null;
  return (
    <Panel
      title="Pouch"
      className="game-panel pouch-panel"
      aria-label="Pouch"
      data-pouch="open"
    >
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
      >
        Pouch ({totalOf(inventory)})
      </button>
      {note && <p role="status">{note}</p>}
      {open && (
        <>
          <div className="game-row">
            {ITEMS.filter((i) => (inventory[i.id] ?? 0) > 0).map((i) => (
              <button
                key={i.id}
                type="button"
                onClick={() => takeFromPouch(i.id)}
              >
                Use {i.name} ({inventory[i.id]})
              </button>
            ))}
          </div>
          {strainCollection.length > 0 && (
            <section aria-label="Strain collection">
              <h3>
                Strain collection ({strainCollection.length}/
                {NAMED_STRAIN_IDS.length})
              </h3>
              <ul>
                {strainCollection.map((id) => (
                  <li key={id}>
                    {NAMED_STRAINS[id].name} · {NAMED_STRAINS[id].base} ·{" "}
                    {NAMED_STRAINS[id].detail}
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}
    </Panel>
  );
}
