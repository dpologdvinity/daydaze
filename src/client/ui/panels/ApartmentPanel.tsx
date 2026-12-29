// The apartment's decorating panel: lock the door, practice at the shelf, and
// place, select, rotate, move or remove furniture on the home grid. Every
// change goes through the pure helpers in src/game/home/decor.ts, which return
// null when a piece does not fit.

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

type Change = (items: Furniture[] | null, cue: ApartmentCue) => void;

// Decorating panel for the apartment. Pick a piece, then tap a grid cell to
// place it; tap a placed piece to select it, then rotate, move or remove it.
// Only pieces in the stash can be placed; buy more at the Thrift Temple.
export function ApartmentPanel({
  home,
  stash,
  onChange,
  onShelf,
  children,
  save,
  onCook,
}: {
  home: HomeSave;
  stash: Stash;
  onChange: (home: HomeSave) => void;
  onShelf: () => void;
  children?: ReactNode;
  save: SaveV1;
  onCook: (run: CookingRun) => void;
}) {
  const [cooking, setCooking] = useState(false);
  const [growing, setGrowing] = useState(false);
  const [choice, setChoice] = useState<FurnitureId | null>(null);
  const [picked, setPicked] = useState<number | null>(null);
  const [moving, setMoving] = useState(false);
  const [variant, setVariant_] = useState(0);
  const [note, setNote] = useState("");

  const apply = (next: Furniture[] | null, done: string, cue: ApartmentCue) => {
    if (next === null) {
      setNote("No room there, or none left.");
      return;
    }
    onChange({ ...home, furniture: next });
    playApartmentCue(cue);
    setNote(done);
  };

  const selectedPiece = picked !== null ? home.furniture[picked] : undefined;
  const wallSelected =
    selectedPiece !== undefined && FURNITURE_CATALOG[selectedPiece.id].wall;

  // the back-wall strip: wall pieces are placed, selected and moved here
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
  const change: Change = (items, cue) => apply(items, "Done.", cue);
  // a group with nothing in the stash is left off the list
  const ownedIds = FURNITURE_IDS.filter((id) => ownedCount(stash, id) > 0);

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
        aria-pressed={home.guests === "use"}
        onClick={() => {
          onChange(toggleGuests(home));
          playApartmentCue("switch");
        }}
      >
        Guests: {home.guests === "use" ? "can use things" : "look only"}
      </button>
      <button type="button" onClick={onShelf}>
        Practice at the shelf
      </button>
      <button type="button" onClick={() => setCooking(true)}>
        Home cooking
      </button>
      <button
        type="button"
        onClick={() => collectionsBook.set({ open: true, tab: "Album" })}
      >
        Photo album
      </button>
      {ADULT_OK && (
        <button type="button" onClick={() => setGrowing(true)}>
          Grow garden
        </button>
      )}
      {children}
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
