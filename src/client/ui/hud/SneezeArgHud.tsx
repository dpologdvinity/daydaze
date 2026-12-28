// Branching sneeze argument panel shown when you and an NPC get into it over
// a sneeze. Uses the shared Panel kit.

import {
  stepSneezeArg,
  type ArgChoiceTone,
  type SneezeArg,
} from "../../../game/health/coldArgs.ts";
import { coldRoll } from "../../../game/health/cold.ts";
import { Panel } from "../kit/index.ts";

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
    const next = stepSneezeArg(arg, tone, coldRoll());
    onUpdate(next);
  };
  return (
    <Panel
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
