// Thrift projects are bought in the shop and finished at the player's apartment.
import { useState } from "react";
import {
  serviceIsOpen,
  useServiceStatus,
} from "../../city/weather/daylight.ts";
import { Chip, Panel } from "../kit/index.ts";
import {
  ANTIQUE_PRICE,
  formatProvenance,
  formatRestorationStage,
  type Restoration,
  type RestorationAction,
} from "../../../game/hobbies/restoration.ts";

export function RestorationPanel({
  project,
  coins,
  atShop,
  onAction,
}: {
  project?: Restoration | undefined;
  coins: number;
  atShop: boolean;
  onAction: (action: RestorationAction) => void;
}) {
  const [hidden, setHidden] = useState(false);
  const closed = useServiceStatus("thrift-temple");
  const provenance = project ? formatProvenance(project) : "";
  const stageLabel = project ? formatRestorationStage(project) : "";
  if (atShop) {
    if (hidden) {
      return (
        <button
          type="button"
          className="hud-restore-chip restoration-chip"
          aria-label="Show flea market find"
          onClick={() => setHidden(false)}
        >
          Flea market find
        </button>
      );
    }
    return (
      <Panel
        title="Flea market find"
        className="room-game-panel"
        onClose={() => setHidden(true)}
        closeLabel="Hide flea market find"
      >
        <p>Antique drum bookcase table · Thrift Temple</p>
        <button
          type="button"
          disabled={!!project || coins < ANTIQUE_PRICE || !!closed}
          onClick={() => {
            if (serviceIsOpen("thrift-temple")) onAction("buy");
          }}
        >
          Buy worn table · {ANTIQUE_PRICE} coins
        </button>
        {project && (
          <>
            <Chip
              tone={project.stage === "finished" ? "ok" : "accent"}
              dot
              aria-label="Restoration progress"
            >
              {stageLabel}
            </Chip>
            <p aria-label="Provenance">{provenance || "Origin not recorded"}</p>
            <p>
              {project.stage === "finished"
                ? "Your restoration is finished."
                : "Project acquired. Continue in your apartment."}
            </p>
          </>
        )}
      </Panel>
    );
  }
  if (!project) return null;
  if (hidden) {
    return (
      <button
        type="button"
        className="hud-restore-chip restoration-chip"
        aria-label="Show restoration workbench"
        onClick={() => setHidden(false)}
      >
        Restoration
      </button>
    );
  }
  return (
    <Panel
      title="Antique restoration"
      className="room-game-panel"
      aria-label="Restoration workbench"
      onClose={() => setHidden(true)}
      closeLabel="Hide restoration workbench"
    >
      <p>Drum bookcase table</p>
      <Chip
        tone={project.stage === "finished" ? "ok" : "accent"}
        dot
        aria-label="Restoration progress"
      >
        {stageLabel}
      </Chip>
      <p aria-label="Provenance">{provenance || "Origin not recorded"}</p>
      {project.stage === "worn" && (
        <button type="button" onClick={() => onAction("clean")}>
          Clean the table
        </button>
      )}
      {project.stage === "cleaned" && (
        <button type="button" onClick={() => onAction("sand")}>
          Sand the wood
        </button>
      )}
      {project.stage === "sanded" && (
        <div className="game-row">
          <button type="button" onClick={() => onAction("natural")}>
            Natural oil finish
          </button>
          <button type="button" onClick={() => onAction("walnut")}>
            Dark walnut finish
          </button>
        </div>
      )}
      {project.stage === "finished" && (
        <p role="status">
          Restored · {project.finish}. Place your table from the furniture
          stash.
        </p>
      )}
      {project.stage === "finished" && (
        <button type="button" onClick={() => setHidden(true)}>
          Dismiss workbench
        </button>
      )}
    </Panel>
  );
}
