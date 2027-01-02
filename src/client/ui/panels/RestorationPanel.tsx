// Thrift restoration projects (a table, and other flea market finds) are bought
// in the Thrift Temple and finished at the player's apartment workbench. The
// stages and finishes are in `src/game/hobbies/restoration.ts`; `onAction`
// reports the player's choice (buy, clean, sand or a finish) to the caller.
import { AntiqueWorkshopPanel } from "../../rooms/home/antiques/AntiqueWorkshopPanel.tsx";
import type { AntiqueAction } from "../../../game/hobbies/antiqueWorkshop.ts";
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

/**
 * `atShop` shows every project (buy/start); elsewhere only projects the
 * player already owns. `selected` falls back to the first available project
 * when the chosen one is not listed. Returns null with nothing to show. While
 * the Thrift Temple is shut the Buy button is disabled (no notice is drawn).
 * `projects` holds the owned project per kind, `coins` gates the price.
 */
export function RestorationPanel({
  projects,
  coins,
  atShop,
  onAction,
  onAntiqueAction,
}: {
  projects: RestorationProjects;
  coins: number;
  atShop: boolean;
  onAction: (project: RestorationProjectId, action: RestorationAction) => void;
  onAntiqueAction?: (action: AntiqueAction) => void;
}) {
  // The player collapsed the panel to a chip (shared by both modes).
  const [hidden, setHidden] = useState(false);
  const [appraisal, setAppraisal] = useState(false);
  // The project tab chosen; `active` below is the one actually shown.
  const [selected, setSelected] = useState<RestorationProjectId>("table");
  // The projects to list: all at the shop, else only those already owned.
  const available = atShop
    ? RESTORATION_IDS
    : RESTORATION_IDS.filter((id) => projects[RESTORATION_PROJECTS[id].key]);
  const active = available.includes(selected) ? selected : available[0];
  // The closed-sign message (null while open). Must stay above the early return: hooks run every render.
  const closed = useServiceStatus("thrift-temple");
  const appraisalButton = onAntiqueAction && (
    <button type="button" onClick={() => setAppraisal(true)}>
      Antique appraisal workshop
    </button>
  );
  if (appraisal && onAntiqueAction)
    return (
      <AntiqueWorkshopPanel
        atShop={atShop}
        onBack={() => setAppraisal(false)}
        onAction={onAntiqueAction}
      />
    );
  if (!active)
    return appraisalButton ? (
      <Panel title="Restoration workbench" className="room-game-panel">
        {appraisalButton}
      </Panel>
    ) : null;
  const config = RESTORATION_PROJECTS[active];
  const project = projects[config.key];
  const act = (action: RestorationAction) => onAction(active, action);
  const provenance = project ? formatProvenance(project) : "";
  const stageLabel = project ? formatRestorationStage(project) : "";
  // A project switcher, only when there is more than one to choose from.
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
  // Shop mode: buy a worn project; once owned, a progress summary.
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
        {appraisalButton}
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
  // Workbench mode (the apartment): nothing to show until a project is owned.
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
      {appraisalButton}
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
      {/* One action per stage: clean (worn) -> sand (cleaned) -> choose a finish (sanded) -> finished */}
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
