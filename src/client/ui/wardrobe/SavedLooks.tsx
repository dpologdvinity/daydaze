// Named snapshots of the whole character (look, body shape and swimwear),
// available on every dressing tab. Mounted by `MirrorPanel.tsx`; the storage
// rules (cap, name length, replace-by-name) are in `src/game/avatar/closet.ts`.
import { useState } from "react";
import {
  deleteLook,
  MAX_LOOKS,
  MAX_NAME,
  saveLook,
  type ClosetSave,
} from "../../../game/avatar/closet.ts";
import type { BodyShape } from "../../../game/avatar/body.ts";
import type { Look, SwimLook } from "../../../game/avatar/look.ts";
import { unlockedLook } from "../../../game/economy/shop.ts";
import { playWardrobeEquip, playWardrobeSave } from "./wardrobeAudio.ts";

/**
 * Save/load/delete UI over `closet.looks` (capped at MAX_LOOKS, names at
 * MAX_NAME chars). Saving an existing name replaces it. Loading re-runs the
 * look through `unlockedLook` so garments the player no longer owns in
 * `wardrobe` are dropped (the saved body and swimwear load as stored). The
 * `look`, `body` and `swim` props are what is worn now and get saved.
 */
export function SavedLooks({
  closet,
  setCloset,
  look,
  setLook,
  body,
  setBody,
  swim,
  setSwim,
  wardrobe,
}: {
  closet: ClosetSave;
  setCloset: (closet: ClosetSave) => void;
  look: Look;
  setLook: (look: Look) => void;
  body: BodyShape;
  setBody: (body: BodyShape) => void;
  swim: SwimLook;
  setSwim: (swim: SwimLook) => void;
  wardrobe: readonly string[];
}) {
  // The text in the name field, and the polite status line shown after each action.
  const [name, setName] = useState("");
  const [note, setNote] = useState("");
  // Older saves may lack the list.
  const looks = closet.looks ?? [];
  return (
    <section className="closet-outfits" aria-label="Saved looks">
      <h3>Saved looks</h3>
      <p className="closet-empty">
        Keep your face, hair, makeup, body, clothes and swimwear together. Reuse
        a name to replace a look.
      </p>
      <form
        className="row"
        onSubmit={(event) => {
          event.preventDefault();
          const trimmed = name.trim();
          const existed = looks.some((saved) => saved.name === trimmed);
          const next = saveLook(closet, name, look, body, swim);
          // saveLook returns the same object when it refuses: an empty name,
          // or the cap is reached with a new name.
          if (next === closet) {
            setNote(
              trimmed === ""
                ? "Give the look a name first."
                : `You can keep ${MAX_LOOKS} looks. Delete one or reuse a name to replace it.`,
            );
            return;
          }
          setCloset(next);
          setName("");
          setNote(
            existed
              ? `Look “${trimmed}” replaced in your saved looks.`
              : `Look “${trimmed}” added to your saved looks.`,
          );
          playWardrobeSave();
        }}
      >
        <input
          type="text"
          aria-label="Look name"
          placeholder="Name this look"
          maxLength={MAX_NAME}
          value={name}
          onChange={(event) => setName(event.target.value)}
        />
        <button type="submit" className="chip">
          Save this look
        </button>
      </form>
      {note && (
        <p role="status" className="closet-empty">
          {note}
        </p>
      )}
      {looks.length === 0 ? (
        <p className="closet-empty">
          No saved looks yet. Keep up to {MAX_LOOKS}.
        </p>
      ) : (
        <ul className="closet-saved">
          {looks.map((saved) => (
            <li key={saved.name}>
              <button
                type="button"
                className="chip"
                aria-label={`Load look ${saved.name}`}
                onClick={() => {
                  setLook(unlockedLook({ ...saved.look }, wardrobe));
                  setBody({ ...saved.body });
                  setSwim({ ...saved.swim });
                  setNote(`Look “${saved.name}” loaded.`);
                  playWardrobeEquip();
                }}
              >
                {saved.name}
              </button>
              <button
                type="button"
                className="chip"
                aria-label={`Delete look ${saved.name}`}
                onClick={() => {
                  setCloset(deleteLook(closet, saved.name));
                  setNote(`Look “${saved.name}” deleted.`);
                }}
              >
                Delete
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
