// Interior design briefs and portfolio floor-plan previews inside the real
// apartment decorator. The existing editor controls modify the private draft.
import { useState } from "react";
import { drawDesignPrint } from "./designPrint.ts";
import { filePhoto, downloadPhoto } from "../../world/Photo.tsx";
import {
  DESIGN_BRIEFS,
  DESIGN_IDS,
  designFeedback,
  sameDesign,
  type DesignDraft,
  type DesignId,
  type DesignPortfolio,
} from "../../../game/home/designCommissions.ts";
import {
  FURNITURE_CATALOG,
  HOME_GRID,
  footprint,
  type Furniture,
} from "../../../game/home/decor.ts";

/** A compact, readable plan drawn from the same dimensions as placed furniture. */
function FloorPlan({
  pieces,
  label,
}: {
  pieces: readonly Furniture[];
  label: string;
}) {
  return (
    <figure className="design-plan">
      <figcaption>{label}</figcaption>
      <div
        className="design-floor"
        style={{
          gridTemplateColumns: `repeat(${HOME_GRID.columns}, minmax(0, 1fr))`,
          gridTemplateRows: `repeat(${HOME_GRID.rows + 1}, minmax(16px, 1fr))`,
        }}
        role="img"
        aria-label={`${label}: ${pieces.map((p) => FURNITURE_CATALOG[p.id].name + " at " + (p.cell[0] + 1) + ", " + (p.cell[1] + 1)).join("; ") || "empty room"}`}
      >
        {pieces.map((p, index) => {
          const item = FURNITURE_CATALOG[p.id];
          const { w: width, d: depth } = footprint(p.id, p.rotation);
          return (
            <span
              key={index}
              className={`design-piece design-tint-${p.variant ?? 0}`}
              style={{
                gridColumn: `${p.cell[0] + 1} / span ${width}`,
                gridRow: item.wall ? "1" : `${p.cell[1] + 2} / span ${depth}`,
              }}
              title={item.name}
            >
              {item.name}
            </span>
          );
        })}
      </div>
    </figure>
  );
}

export function DesignCommissions({
  draft,
  portfolio,
  onStart,
  onCancel,
  onSubmit,
  canSubmit,
}: {
  draft: DesignDraft | null;
  portfolio: DesignPortfolio | undefined;
  onStart: (id: DesignId) => void;
  onCancel: () => void;
  onSubmit: () => void;
  canSubmit: boolean;
}) {
  const [printNote, setPrintNote] = useState("");
  const print = (entry: DesignDraft) => {
    const canvas = document.createElement("canvas");
    const result = drawDesignPrint(canvas, entry)
      ? filePhoto(canvas, DESIGN_BRIEFS[entry.id].title, new Date())
      : null;
    if (result) downloadPhoto(result);
    setPrintNote(
      result?.saved
        ? "Design print added to your album."
        : result
          ? "Print downloaded; album storage was unavailable."
          : "Unable to make a print.",
    );
  };
  const feedback = draft ? designFeedback(draft.id, draft.after) : null;
  return (
    <section className="design-commissions" aria-label="Design commissions">
      <h3>Design commissions</h3>
      <p>
        Use your own furniture to style three room briefs. Each first acceptance
        earns 30 Fame XP and keeps its original portfolio plan.
      </p>
      {draft && feedback ? (
        <>
          <h4>{DESIGN_BRIEFS[draft.id].title}</h4>
          <p>
            Private draft. Use the furniture grid below to design. Leaving
            discards unsubmitted changes.
          </p>
          <div className="design-comparison">
            <FloorPlan pieces={draft.before} label="Before" />
            <FloorPlan pieces={draft.after} label="Preview" />
          </div>
          <ul aria-label="Brief requirements">
            {DESIGN_BRIEFS[draft.id].requirements.map((requirement, i) => (
              <li key={requirement}>
                {feedback[i] ? "✓" : "○"} {requirement}
              </li>
            ))}
          </ul>
          <p role="status">
            Quality{" "}
            {Math.round(
              (feedback.filter(Boolean).length / feedback.length) * 100,
            )}
            %
            {sameDesign(draft.before, draft.after)
              ? " · Make a change to the layout."
              : ""}
          </p>
          {!canSubmit &&
            feedback.every(Boolean) &&
            !sameDesign(draft.before, draft.after) && (
              <p>
                The saved home or inventory may have changed. Cancel and restart
                if needed.
              </p>
            )}
          <button
            type="button"
            disabled={
              !canSubmit ||
              !feedback.every(Boolean) ||
              sameDesign(draft.before, draft.after)
            }
            onClick={onSubmit}
          >
            {portfolio?.[draft.id]
              ? "Apply restyled design"
              : "Apply design and save portfolio"}
          </button>
          <button type="button" onClick={onCancel}>
            Cancel draft
          </button>
        </>
      ) : (
        <>
          <p>
            {DESIGN_IDS.filter((id) => portfolio?.[id]).length} /{" "}
            {DESIGN_IDS.length} portfolio briefs
          </p>
          {DESIGN_IDS.map((id) => (
            <button key={id} type="button" onClick={() => onStart(id)}>
              {" "}
              {portfolio?.[id] ? "Restyle" : "Start"} {DESIGN_BRIEFS[id].title}
            </button>
          ))}
          {DESIGN_IDS.map((id) => {
            const entry = portfolio?.[id];
            return entry ? (
              <details key={id}>
                <summary>
                  {DESIGN_BRIEFS[id].title} · Accepted · Quality 100%
                </summary>
                <div className="design-comparison">
                  <FloorPlan pieces={entry.before} label="Before" />
                  <FloorPlan pieces={entry.after} label="Accepted design" />
                </div>
                <button type="button" onClick={() => print(entry)}>
                  Save portfolio print
                </button>
              </details>
            ) : null;
          })}
          {printNote && <p role="status">{printNote}</p>}
        </>
      )}
    </section>
  );
}
