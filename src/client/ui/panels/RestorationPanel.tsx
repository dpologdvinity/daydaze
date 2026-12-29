// Thrift projects are bought in the shop and finished at the player's apartment.
import { useState } from "react";
import {
  serviceIsOpen,
  useServiceStatus,
} from "../../city/weather/daylight.ts";
import { Button, Chip, Panel } from "../kit/index.ts";
import {
  RESTORATION_IDS,
  RESTORATION_PROJECTS,
  formatProvenance,
  formatRestorationStage,
  type RestorationAction,
  type RestorationProjectId,
  type RestorationProjects,
} from "../../../game/hobbies/restoration.ts";

// `atShop` shows every project (buy/start); elsewhere only projects the
// player already owns. `selected` falls back to the first available project
// when the chosen one is not listed. Returns null with nothing to show, and
// shows a closed notice while the Thrift Temple is shut.
export function RestorationPanel({
  projects,
  coins,
  atShop,
  onAction,
}: {
  projects: RestorationProjects;
  coins: number;
  atShop: boolean;
  onAction: (project: RestorationProjectId, action: RestorationAction) => void;
}) {
  const [hidden, setHidden] = useState(false);
  const [selected, setSelected] = useState<RestorationProjectId>("table");
  const available = atShop
    ? RESTORATION_IDS
    : RESTORATION_IDS.filter((id) => projects[RESTORATION_PROJECTS[id].key]);
  const active = available.includes(selected) ? selected : available[0];
  const closed = useServiceStatus("thrift-temple");
  if (!active) return null;
  const config = RESTORATION_PROJECTS[active];
  const project = projects[config.key];
  const act = (action: RestorationAction) => onAction(active, action);
  const provenance = project ? formatProvenance(project) : "";
  const stageLabel = project ? formatRestorationStage(project) : "";
  const picker = available.length > 1 && (
    <div className="game-row" role="group" aria-label="Restoration projects">
      {available.map((id) => (
        <Button
          key={id}
          type="button"
          aria-pressed={active === id}
          onClick={() => setSelected(id)}
        >
          {RESTORATION_PROJECTS[id].label}
        </Button>
      ))}
    </div>
  );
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
        {picker}
        <p>{config.label} · Thrift Temple</p>
        <button
          type="button"
          disabled={!!project || coins < config.price || !!closed}
          onClick={() => {
            if (serviceIsOpen("thrift-temple")) act("buy");
          }}
        >
          Buy worn {config.noun} · {config.price} coins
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
      {picker}
      <p>{config.label}</p>
      <Chip
        tone={project.stage === "finished" ? "ok" : "accent"}
        dot
        aria-label="Restoration progress"
      >
        {stageLabel}
      </Chip>
      <p aria-label="Provenance">{provenance || "Origin not recorded"}</p>
      {project.stage === "worn" && (
        <button type="button" onClick={() => act("clean")}>
          Clean the {config.noun}
        </button>
      )}
      {project.stage === "cleaned" && (
        <button type="button" onClick={() => act("sand")}>
          Sand the wood
        </button>
      )}
      {project.stage === "sanded" && (
        <div className="game-row">
          <button type="button" onClick={() => act("natural")}>
            Natural oil finish
          </button>
          <button type="button" onClick={() => act("walnut")}>
            Dark walnut finish
          </button>
        </div>
      )}
      {project.stage === "finished" && (
        <>
          <p role="status">
            Restored · {project.finish}. Place your {config.noun} from the
            furniture stash.
          </p>
          <button type="button" onClick={() => setHidden(true)}>
            Dismiss workbench
          </button>
        </>
      )}
    </Panel>
  );
}
