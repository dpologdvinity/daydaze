// The apartment's decorating panel: lock the door, practice at the shelf, and
// place, select, rotate, move or remove furniture on the home grid. Every
// change goes through the pure helpers in src/game/home/decor.ts and
// placement.ts, which return null when a piece does not fit or none is left.
// It also launches the home cooking panel and (18+ only) the grow garden, each
// of which replaces this panel while open. The grids are plain buttons, so the
// panel works by touch and keyboard. Styles: `.home-*` in `../styles/panels.css`.
// Lazy-loaded and mounted by `App.tsx` while the player is in the apartment.

import { DesignCommissions } from "./DesignCommissions.tsx";
import {
  submitDesign,
  type DesignDraft,
  type DesignId,
} from "../../../game/home/designCommissions.ts";
import { Panel } from "../kit/index.ts";
import { CookingPanel } from "../../rooms/home/homeCooking/CookingPanel.tsx";
import type { CookingRun } from "../../../game/hobbies/cooking.ts";
import type { SaveV1 } from "../../../game/save.ts";
import { collectionsBook } from "../state/collectionsBook.ts";
import { ADULT_OK } from "../../adult.ts";
import { GrowPanel } from "../../rooms/home/apartmentbuild/GrowPanel.tsx";
import { useState, type ReactNode } from "react";
import {
  FURNITURE_CATALOG,
  FURNITURE_GROUPS,
  FURNITURE_IDS,
  WINDOW_COLUMNS,
  defaultVariant,
  lookGroups,
  HOME_GRID,
  moveFurniture,
  pieceAt,
  removeFurniture,
  rotateFurniture,
  setVariant,
  wallPieceAt,
  type Furniture,
  type FurnitureId,
} from "../../../game/home/decor.ts";
import {
  toggleGuests,
  toggleLock,
  type HomeSave,
} from "../../../game/home/home.ts";
import { ownedCount, placeOwned, spare } from "../../../game/home/placement.ts";
import type { Stash } from "../../../game/home/stash.ts";
import {
  playApartmentCue,
  type ApartmentCue,
} from "../../rooms/home/apartmentAudio.ts";

/** Applies a furniture list from a pure helper (null = it did not fit) and plays a sound cue. */
type Change = (items: Furniture[] | null, cue: ApartmentCue) => void;

/**
 * Decorating panel for the apartment. Pick a piece, then tap a grid cell to
 * place it; tap a placed piece to select it, then rotate, move or remove it.
 * Only pieces in the stash can be placed; buy more at the Thrift Temple.
 * `onChange` receives every new `HomeSave`; `onShelf` starts the pocketing
 * practice; `children` render between the buttons and the furniture list;
 * `save` and `onCook` feed the cooking panel.
 */
export function ApartmentPanel({
  home: savedHome,
  stash,
  onChange: saveHome,
  onCommission,
  canAcceptCommission,
  onShelf,
  children,
  save,
  onCook,
}: {
  home: HomeSave;
  stash: Stash;
  onChange: (home: HomeSave) => void;
  onCommission: (draft: DesignDraft) => boolean;
  canAcceptCommission: boolean;
  onShelf: () => void;
  children?: ReactNode;
  save: SaveV1;
  onCook: (run: CookingRun) => void;
}) {
  // Private plans reuse the normal editor; only explicit acceptance writes the home.
  const [draft, setDraft] = useState<DesignDraft | null>(null);
  const [commissions, setCommissions] = useState(false);
  const home = draft
    ? { ...savedHome, furniture: [...draft.after] }
    : savedHome;
  const onChange = (next: HomeSave) => {
    if (draft) setDraft({ ...draft, after: next.furniture });
    else saveHome(next);
  };
  // Sub-panels that take over the whole panel while open.
  const [cooking, setCooking] = useState(false);
  const [growing, setGrowing] = useState(false);
  // The stash piece chosen to place next (null: none).
  const [choice, setChoice] = useState<FurnitureId | null>(null);
  // Index in `home.furniture` of the selected placed piece (null: none).
  const [picked, setPicked] = useState<number | null>(null);
  // The next grid tap moves the selected piece there instead of selecting.
  const [moving, setMoving] = useState(false);
  // The look (variant index) the chosen piece will be placed with.
  const [variant, setVariant_] = useState(0);
  // The status line at the bottom, announced politely.
  const [note, setNote] = useState("");

  const resetSelection = () => {
    setChoice(null);
    setPicked(null);
    setMoving(false);
    setNote("");
  };
  const startDesign = (id: DesignId) => {
    resetSelection();
    setDraft({ id, before: savedHome.furniture, after: savedHome.furniture });
  };
  const cancelDesign = () => {
    resetSelection();
    setDraft(null);
    playApartmentCue("cancel");
  };
  const canSubmit =
    canAcceptCommission &&
    draft !== null &&
    submitDesign(savedHome, stash, save.designPortfolio, draft) !== null;
  // Commits a helper's result: null means it did not fit (note only), else
  // saves the new furniture, plays `cue` and shows `done`.
  const apply = (next: Furniture[] | null, done: string, cue: ApartmentCue) => {
    if (next === null) {
      setNote("No room there, or none left.");
      return;
    }
    onChange({ ...home, furniture: next });
    playApartmentCue(cue);
    setNote(done);
  };

  // The selected piece, if any, and whether it hangs on the back wall.
  const selectedPiece = picked !== null ? home.furniture[picked] : undefined;
  const wallSelected =
    selectedPiece !== undefined && FURNITURE_CATALOG[selectedPiece.id].wall;

  // the back-wall strip: wall pieces are placed, selected and moved here.
  // Order of checks: move the selected wall piece, place the chosen piece, else select.
  const onWall = (column: number) => {
    if (moving && picked !== null && wallSelected) {
      apply(
        moveFurniture(home.furniture, picked, [column, 0]),
        "Moved.",
        "move",
      );
      setMoving(false);
      return;
    }
    if (choice !== null) {
      if (!FURNITURE_CATALOG[choice].wall) {
        setNote("That one stands on the floor.");
        return;
      }
      apply(
        placeOwned(stash, home.furniture, choice, [column, 0], 0, variant),
        `Hung ${FURNITURE_CATALOG[choice].name}.`,
        "place",
      );
      setChoice(null);
      return;
    }
    const index = wallPieceAt(home.furniture, column);
    setPicked(index >= 0 ? index : null);
    setNote(index >= 0 ? "Selected. Move or remove it." : "");
  };

  // A floor-grid tap. Wall pieces cannot be placed or moved here (the note
  // points to the wall strip); otherwise the same order: move, place, select.
  const onCell = (column: number, row: number) => {
    if (moving && picked !== null && wallSelected) {
      setNote("Tap the back wall strip to move it.");
      return;
    }
    if (choice !== null && FURNITURE_CATALOG[choice].wall) {
      setNote("Tap the back wall strip to hang it.");
      return;
    }
    if (moving && picked !== null) {
      apply(
        moveFurniture(home.furniture, picked, [column, row]),
        "Moved.",
        "move",
      );
      setMoving(false);
      return;
    }
    if (choice !== null) {
      apply(
        placeOwned(stash, home.furniture, choice, [column, row], 0, variant),
        `Placed ${FURNITURE_CATALOG[choice].name}.`,
        "place",
      );
      setChoice(null);
      return;
    }
    const index = pieceAt(home.furniture, column, row);
    setPicked(index >= 0 ? index : null);
    setNote(index >= 0 ? "Selected. Rotate, move or remove it." : "");
  };

  const selected = selectedPiece;
  // the looks on offer: the piece about to be placed, else the selected one
  const lookId = choice ?? selected?.id ?? null;
  const looks = lookId === null ? [] : FURNITURE_CATALOG[lookId].variants;
  const shownLook = choice !== null ? variant : (selected?.variant ?? 0);
  // for the selected-piece buttons, which only need a generic "Done." note
  const change: Change = (items, cue) => apply(items, "Done.", cue);
  // a group with nothing in the stash is left off the list
  const ownedIds = FURNITURE_IDS.filter((id) => ownedCount(stash, id) > 0);

  // The cooking and grow panels replace this one while open.
  if (cooking)
    return (
      <CookingPanel
        save={save}
        onCook={onCook}
        onClose={() => setCooking(false)}
      />
    );
  if (ADULT_OK && growing)
    return <GrowPanel onClose={() => setGrowing(false)} />;

  return (
    <Panel
      title="Decorate your apartment"
      className="home-panel"
      aria-label="Decorate your apartment"
    >
      <button
        type="button"
        disabled={draft !== null}
        aria-pressed={home.locked}
        onClick={() => {
          onChange(toggleLock(home));
          playApartmentCue("switch");
        }}
      >
        Door: {home.locked ? "locked" : "unlocked"}
      </button>
      <button
        type="button"
        disabled={draft !== null}
        aria-pressed={home.guests === "use"}
        onClick={() => {
          onChange(toggleGuests(home));
          playApartmentCue("switch");
        }}
      >
        Guests: {home.guests === "use" ? "can use things" : "look only"}
      </button>
      <button type="button" disabled={draft !== null} onClick={onShelf}>
        Practice at the shelf
      </button>
      <button
        type="button"
        disabled={draft !== null}
        onClick={() => setCooking(true)}
      >
        Home cooking
      </button>
      <button
        type="button"
        onClick={() => collectionsBook.set({ open: true, tab: "Album" })}
      >
        Photo album
      </button>
      {ADULT_OK && (
        <button
          type="button"
          disabled={draft !== null}
          onClick={() => setGrowing(true)}
        >
          Grow garden
        </button>
      )}
      <button
        type="button"
        aria-expanded={commissions}
        disabled={draft !== null}
        onClick={() => setCommissions(!commissions)}
      >
        Design commissions
      </button>
      {commissions && (
        <DesignCommissions
          draft={draft}
          portfolio={save.designPortfolio}
          onStart={startDesign}
          onCancel={cancelDesign}
          canSubmit={canSubmit}
          onSubmit={() => {
            if (!draft || !canSubmit) return;
            if (!onCommission(draft)) {
              setNote(
                "The saved home changed or is not ready. Your draft is still here.",
              );
              return;
            }
            setDraft(null);
            resetSelection();
            playApartmentCue("place");
          }}
        />
      )}
      {!draft && children}
      <fieldset>
        <legend>Furniture</legend>
        <p>Buy more at the Thrift Temple.</p>
        {FURNITURE_GROUPS.filter((group) =>
          ownedIds.some((id) => FURNITURE_CATALOG[id].group === group),
        ).map((group) => (
          <details key={group} open>
            <summary>{group}</summary>
            {ownedIds
              .filter((id) => FURNITURE_CATALOG[id].group === group)
              .map((id) => (
                <button
                  key={id}
                  type="button"
                  aria-pressed={choice === id}
                  onClick={() => {
                    // Tapping the chosen piece again cancels the choice.
                    const canceling = choice === id;
                    setChoice(canceling ? null : id);
                    setVariant_(defaultVariant(id));
                    setPicked(null);
                    setMoving(false);
                    if (canceling) {
                      playApartmentCue("cancel");
                      setNote("");
                    } else {
                      setNote(
                        `Tap a cell to place the ${FURNITURE_CATALOG[id].name}.`,
                      );
                    }
                  }}
                >
                  {FURNITURE_CATALOG[id].name} (
                  {spare(stash, home.furniture, id)} left)
                </button>
              ))}
          </details>
        ))}
      </fieldset>
      {/* The back wall: one strip of columns; window columns cannot hold a piece. */}
      <div
        className="home-grid"
        aria-label="Back wall"
        style={{ gridTemplateColumns: `repeat(${HOME_GRID.columns}, 1fr)` }}
      >
        {Array.from({ length: HOME_GRID.columns }, (_, column) => {
          const index = wallPieceAt(home.furniture, column);
          const inWindow = WINDOW_COLUMNS.includes(column);
          const label = inWindow
            ? `Window ${column + 1}`
            : index >= 0
              ? `${FURNITURE_CATALOG[home.furniture[index].id].name} on the wall at ${column + 1}`
              : `Empty wall ${column + 1}`;
          return (
            <button
              key={label}
              type="button"
              className="home-cell home-wall"
              aria-label={label}
              aria-pressed={index >= 0 && index === picked}
              disabled={inWindow}
              onClick={() => onWall(column)}
            >
              {index >= 0 ? "▬" : ""}
            </button>
          );
        })}
      </div>
      {/* The floor grid, row by row; "■" marks a cell holding a piece. */}
      <div
        className="home-grid"
        style={{ gridTemplateColumns: `repeat(${HOME_GRID.columns}, 1fr)` }}
      >
        {Array.from({ length: HOME_GRID.rows * HOME_GRID.columns }, (_, i) => {
          const column = i % HOME_GRID.columns;
          const row = Math.floor(i / HOME_GRID.columns);
          const index = pieceAt(home.furniture, column, row);
          const label =
            index >= 0
              ? `${FURNITURE_CATALOG[home.furniture[index].id].name} at ${column + 1}, ${row + 1}`
              : `Empty cell ${column + 1}, ${row + 1}`;
          return (
            <button
              key={label}
              type="button"
              className="home-cell"
              aria-label={label}
              aria-pressed={index >= 0 && index === picked}
              onClick={() => onCell(column, row)}
            >
              {index >= 0 ? "■" : ""}
            </button>
          );
        })}
      </div>
      {looks.length > 1 && lookId !== null && (
        <fieldset>
          <legend>Look</legend>
          {lookGroups(lookId).map((group) => {
            const buttons = group.indexes.map((i) => (
              <button
                key={looks[i]}
                type="button"
                aria-pressed={shownLook === i}
                onClick={() => {
                  // Before placing (or with nothing selected) this only picks the look; otherwise it restyles the selected piece.
                  if (choice !== null || picked === null) {
                    setVariant_(i);
                    return;
                  }
                  apply(
                    setVariant(home.furniture, picked, i),
                    `${looks[i]}.`,
                    "switch",
                  );
                }}
              >
                {looks[i]}
              </button>
            ));
            // a named group folds away, open while it holds the shown look
            return group.label === null ? (
              buttons
            ) : (
              <details
                key={group.label}
                open={group.indexes.includes(shownLook) || undefined}
              >
                <summary>{group.label}</summary>
                {buttons}
              </details>
            );
          })}
        </fieldset>
      )}
      {/* Actions on the selected piece; Rotate does not apply to wall pieces. */}
      <fieldset disabled={selected === undefined}>
        <legend>Selected piece</legend>
        <button
          type="button"
          disabled={wallSelected}
          onClick={() => {
            if (picked !== null)
              change(rotateFurniture(home.furniture, picked), "rotate");
          }}
        >
          Rotate
        </button>
        <button
          type="button"
          aria-pressed={moving}
          onClick={() => setMoving(!moving)}
        >
          Move
        </button>
        <button
          type="button"
          onClick={() => {
            if (picked === null) return;
            change(removeFurniture(home.furniture, picked), "remove");
            setPicked(null);
          }}
        >
          Remove
        </button>
      </fieldset>
      <p role="status" className="home-note">
        {note}
      </p>
    </Panel>
  );
}
