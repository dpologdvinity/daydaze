// Branching sneeze argument panel shown when you and an NPC get into it over
// a sneeze. Uses the kit Panel. The branching rules and lines are in
// `src/game/health/coldArgs.ts`; `App.tsx` lazy-loads this and owns the `arg` state.

import {
  stepSneezeArg,
  type ArgChoiceTone,
  type SneezeArg,
} from "../../../game/health/coldArgs.ts";
import { coldRoll } from "../../../game/health/cold.ts";
import { Panel } from "../kit/index.ts";

/**
 * Shows the NPC's line and the player's reply choices. Picking one calls
 * `onUpdate` with the next step (a random roll decides the outcome); once
 * `arg.done`, a single Close button replaces the choices.
 */
export function SneezeArgHud({
  arg,
  onUpdate,
  onClose,
}: {
  arg: SneezeArg;
  onUpdate: (next: SneezeArg) => void;
  onClose: () => void;
}) {
  const choose = (tone: ArgChoiceTone) => {
    // `coldRoll()` is the dice for this step, passed in so the rules stay pure.
    const next = stepSneezeArg(arg, tone, coldRoll());
    onUpdate(next);
  };
  return (
    <Panel
      // The title says who sneezed: the player ("Oops...") or the NPC ("Hey!").
      title={arg.side === "player-sneezed" ? "Oops..." : "Hey!"}
      className="home-panel injury-hud"
      aria-label="Sneeze argument"
      onClose={onClose}
      closeLabel="Close sneeze argument"
    >
      <p role="dialog" aria-live="polite">
        “{arg.npcLine}”
      </p>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "0.35rem" }}>
        {arg.done ? (
          <button type="button" onClick={onClose}>
            Close
          </button>
        ) : (
          arg.choices.map((c) => (
            <button key={c.label} type="button" onClick={() => choose(c.tone)}>
              {c.label}
            </button>
          ))
        )}
      </div>
    </Panel>
  );
}
