// Arrange harvested flowers in the player's own apartment. The home-garden
// counterpart of BouquetPanel.tsx (the shop's builder): same bouquet rules from
// `src/game/`, but stems come from the harvest, not the shop's buckets.
// Lazy-loaded by App.tsx and shown in the apartment; the draft is local state until `onArrange`
// commits it.
import { useState } from "react";
import { Panel } from "../../../ui/kit/index.ts";
import {
  addStem,
  bouquetHarmonyLabel,
  emptyBouquet,
  MAX_STEMS,
  STEMS,
  removeLastStem,
  type Bouquet,
} from "../../../../game/venues/dining/florist.ts";
import {
  arrangeGardenBouquet,
  bouquetPairingNote,
  GARDEN_STEMS,
  type GardenStem,
  type ArrangementOutcome,
} from "../../../../game/hobbies/gardenBouquets.ts";
import type { GardenSave } from "../../../../game/venues/outdoors/garden.ts";

/** Stems the garden can grow (a type-guarded key list of GARDEN_STEMS). */
const stems = Object.keys(GARDEN_STEMS).filter((stem): stem is GardenStem =>
  Object.hasOwn(GARDEN_STEMS, stem),
);

/**
 * Props: `garden` (the save whose produce limits each stem), `sharing` and
 * `hasBouquet` (whether a bouquet is shown to visitors / exists), `onShare`
 * (toggle visitor display) and `onArrange` (commit a draft; resolves with
 * "saved", "temporary" when storage failed, or "rejected" when the harvest no
 * longer covers the draft). Collapsed to one button panel until opened.
 */
export function GardenBouquetPanel({
  garden,
  sharing,
  hasBouquet,
  onShare,
  onArrange,
}: {
  garden: GardenSave;
  sharing: boolean;
  hasBouquet: boolean;
  onShare: (show: boolean) => void;
  onArrange: (draft: Bouquet) => Promise<ArrangementOutcome>;
}) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(emptyBouquet);
  const [note, setNote] = useState("");
  const [pending, setPending] = useState(false);
  const canArrange =
    arrangeGardenBouquet<{ garden: GardenSave; bouquet: Bouquet | null }>(
      { garden, bouquet: null },
      draft,
    ) !== null;
  if (!open)
    return (
      <Panel title="Flower arranging" className="room-game-panel">
        <button type="button" onClick={() => setOpen(true)}>
          Arrange garden flowers
        </button>
        {hasBouquet && (
          <button type="button" onClick={() => onShare(true)}>
            Show current bouquet to visitors
          </button>
        )}
        {sharing && (
          <button type="button" onClick={() => onShare(false)}>
            Hide bouquet from visitors
          </button>
        )}
      </Panel>
    );
  return (
    <Panel
      title="Garden bouquet"
      className="game-panel"
      aria-label="Garden bouquet"
    >
      <button type="button" onClick={() => setOpen(false)}>
        Close bouquet builder
      </button>
      <p>
        {draft.stems.length} stems · {bouquetHarmonyLabel(draft)}
      </p>
      <p>{bouquetPairingNote(draft)}</p>
      <div className="game-row" role="group" aria-label="Harvested stems">
        {stems.map((stem) => {
          const remaining =
            garden.produce[GARDEN_STEMS[stem]] -
            draft.stems.filter((item) => item === stem).length;
          return (
            <button
              key={stem}
              type="button"
              disabled={remaining <= 0 || draft.stems.length >= MAX_STEMS}
              onClick={() => setDraft((current) => addStem(current, stem))}
            >
              {STEMS[stem].name} ({Math.max(0, remaining)})
            </button>
          );
        })}
      </div>
      <button
        type="button"
        disabled={!draft.stems.length}
        onClick={() => setDraft(removeLastStem)}
      >
        Undo stem
      </button>
      <div className="game-row" role="group" aria-label="Vase">
        {(["glass", "ceramic"] as const).map((vaseStyle) => (
          <button
            key={vaseStyle}
            type="button"
            aria-pressed={(draft.vaseStyle ?? "glass") === vaseStyle}
            onClick={() => setDraft((current) => ({ ...current, vaseStyle }))}
          >
            {vaseStyle} vase
          </button>
        ))}
      </div>
      <button
        type="button"
        disabled={!canArrange || pending}
        onClick={() => {
          setPending(true);
          void onArrange(draft).then((result) => {
            setPending(false);
            if (result === "rejected") {
              setNote("Your harvest changed. Choose your stems again.");
              return;
            }
            setDraft(emptyBouquet());
            setNote(
              result === "saved"
                ? "Your garden bouquet is in your apartment vase."
                : "Your bouquet is displayed for this visit, but storage could not save it.",
            );
          });
        }}
      >
        Arrange bouquet
      </button>
      <p role="status">
        {note || "Harvest at least three stems at the community garden."}
      </p>
    </Panel>
  );
}
