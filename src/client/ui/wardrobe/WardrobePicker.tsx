// The closet's mix-and-match pickers: one row per wardrobe slot (top, bottom,
// one-piece, outerwear, legwear, hats, belts, scarves, gloves, bags) with the
// garments the wardrobe may wear, and a color and fabric for the one worn. The
// layering rules are `src/game/avatar/wardrobe.ts`'s. Above the rows, a search
// box, a style filter and favorites narrow a long closet; unowned garments
// appear in a dimmed "buyable" strip under each row with shop prices and links
// to the shop; below them, whole outfits are saved and worn again
// (`src/game/avatar/closet.ts`). Shown in the Mirror's outfit tab
// (`MirrorPanel.tsx`).
import { useState } from "react";
import {
  MAX_NAME,
  MAX_OUTFITS,
  STYLES,
  deleteOutfit,
  filterGarments,
  saveOutfit,
  toggleFavorite,
  type ClosetSave,
  type Style,
} from "../../../game/avatar/closet.ts";
import type { Look } from "../../../game/avatar/look.ts";
import { FABRICS } from "../../../game/avatar/fabrics.ts";
import { OUTFIT_COLORS } from "../../../game/avatar/look.ts";
import {
  garmentPrice,
  garmentShopItem,
  ownsGarment,
  shopName,
  unlockedLook,
} from "../../../game/economy/shop.ts";
import {
  COURIER_OUTFIT,
  GARMENTS,
  encodeWear,
  garment,
  putOn,
  takeOff,
  wearOf,
  type Slot,
} from "../../../game/avatar/wardrobe.ts";
import { Chips, ColorPicker, Tiles } from "../controls.tsx";
import { openShop } from "../state/shopRequest.ts";
import { playWardrobeEquip, playWardrobeSave } from "./wardrobeAudio.ts";

/** The fabric row: the garment's own weave first, then every fabric. */
const FABRIC_OPTIONS = [
  { id: "own", label: "Own weave" },
  ...FABRICS.map(({ id, label }) => ({ id, label })),
];

/** The slots in closet order, with their names. `optional` slots can be left
 * empty (they get a "None" tile); top, bottom and one-piece cannot. */
const ROWS: readonly { slot: Slot; label: string; optional: boolean }[] = [
  { slot: "top", label: "Top", optional: false },
  { slot: "bottom", label: "Bottom", optional: false },
  { slot: "dress", label: "One-piece", optional: false },
  { slot: "outer", label: "Outerwear", optional: true },
  { slot: "legwear", label: "Legwear", optional: true },
  { slot: "hat", label: "Hat", optional: true },
  { slot: "belt", label: "Belt", optional: true },
  { slot: "scarf", label: "Scarf", optional: true },
  { slot: "glove", label: "Gloves", optional: true },
  { slot: "bag", label: "Bag", optional: true },
];

/**
 * `wardrobe` lists the owned garment ids; `closet` holds favorites and saved
 * outfits (changes go out through `setCloset`); `look` and `setLook` carry
 * what is worn, as the encoded `look.wear` string.
 */
export function WardrobePicker({
  look,
  setLook,
  wardrobe,
  closet,
  setCloset,
}: {
  look: Look;
  setLook: (look: Look) => void;
  wardrobe: readonly string[];
  closet: ClosetSave;
  setCloset: (closet: ClosetSave) => void;
}) {
  // The filters over the garment list: search text, style, favorites only.
  const [query, setQuery] = useState("");
  const [style, setStyle] = useState<Style | "all">("all");
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  // The outfit-name field and its status line.
  const [name, setName] = useState("");
  const [note, setNote] = useState("");
  // What is worn per slot, decoded from `look.wear`.
  const wear = wearOf(look);
  // Garments passing the filters; the courier outfit is hidden until owned.
  const shown = filterGarments(
    GARMENTS.filter(
      (g) => g.from !== COURIER_OUTFIT || ownsGarment(g, wardrobe),
    ),
    {
      query,
      style: style === "all" ? undefined : style,
      favoritesOnly,
    },
    closet.favorites,
  );
  // The current outfit's encoded form: saved outfits compare against it.
  const code = encodeWear(wear);
  // Writes a changed wear map back into the look.
  const wearIt = (next: typeof wear) =>
    setLook({ ...look, wear: encodeWear(next) });
  return (
    <>
      <section className="closet-find" aria-label="Find clothes">
        <input
          type="search"
          aria-label="Search clothes"
          placeholder="Search clothes"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <Chips
          label="Style"
          options={[
            { id: "all", label: "All styles" },
            ...STYLES.map((id) => ({
              id,
              label: id.charAt(0).toUpperCase() + id.slice(1),
            })),
          ]}
          value={style}
          onPick={setStyle}
        />
        <button
          type="button"
          className="chip"
          aria-pressed={favoritesOnly}
          onClick={() => setFavoritesOnly(!favoritesOnly)}
        >
          Favorites only
        </button>
        {shown.length === 0 && (
          <p role="status" className="closet-empty">
            No clothes match. Clear the search or the filters.
          </p>
        )}
      </section>
      {ROWS.map(({ slot, label, optional }) => {
        // This row's worn piece (id, color, fabric) and its garment record.
        const worn = wear[slot];
        const wornGarment = worn && garment(worn.id);
        const inRow = shown.filter((g) => g.slot === slot);
        const ownedInRow = inRow.filter((g) => ownsGarment(g, wardrobe));
        const unownedInRow = inRow.filter((g) => !ownsGarment(g, wardrobe));
        // the worn garment stays listed, so the radio group always has a value
        // Tiles for owned garments; unowned ones are listed below the row in the buyable strip.
        const options = [
          ...(optional
            ? [{ id: "none", label: "None", thumbnail: false } as const]
            : []),
          ...(wornGarment && !ownedInRow.includes(wornGarment)
            ? [wornGarment]
            : []),
          ...ownedInRow,
        ];
        return (
          <section key={slot} data-slot={slot}>
            <div className="closet-head">
              <h3>{label}</h3>
              {wornGarment && (
                <button
                  type="button"
                  className="chip favorite"
                  aria-pressed={closet.favorites.includes(wornGarment.id)}
                  aria-label={`Favorite ${wornGarment.label}`}
                  onClick={() =>
                    setCloset(toggleFavorite(closet, wornGarment.id))
                  }
                >
                  {closet.favorites.includes(wornGarment.id) ? "★" : "☆"}
                </button>
              )}
            </div>
            <Tiles
              tiles="garment"
              eagerCount={0}
              label={label}
              options={options}
              value={worn?.id ?? (optional ? "none" : "")}
              onPick={(id) => {
                const current = worn?.id ?? (optional ? "none" : "");
                if (id === current) return;
                wearIt(
                  id === "none"
                    ? takeOff(wear, slot)
                    : putOn(
                        wear,
                        id,
                        worn?.color ?? look.outfitColor,
                        worn?.fabric,
                      ),
                );
                playWardrobeEquip();
              }}
            />
            {unownedInRow.length > 0 && (
              <div
                className="tiles closet-buyable"
                data-tiles="garment"
                role="group"
                aria-label={`Buyable ${label.toLowerCase()}`}
              >
                {/* Unowned garments: each opens the selling shop's counter. */}
                {unownedInRow.map((g) => {
                  const price = garmentPrice(g);
                  const priceTag =
                    price !== null
                      ? `${price} ${price === 1 ? "coin" : "coins"}`
                      : "free";
                  const item = garmentShopItem(g);
                  const store = item ? shopName(item.store) : "Shop";
                  return (
                    <button
                      key={g.id}
                      type="button"
                      className="tile chip unowned dimmed"
                      onClick={() => {
                        if (item) openShop(item.store, store);
                      }}
                      aria-label={`${g.label}, ${priceTag} at ${store}`}
                      title={`${g.label} · ${priceTag} · Open ${store}`}
                    >
                      <img
                        src={`/closet/garment-${g.id}.webp`}
                        alt=""
                        loading="lazy"
                        decoding="async"
                        onError={(event) => {
                          event.currentTarget.hidden = true;
                        }}
                      />
                      <span>{g.label}</span>
                      {price !== null && (
                        <span className="chip-price">{priceTag}</span>
                      )}
                      <span className="chip-shop">Shop</span>
                    </button>
                  );
                })}
              </div>
            )}
            {worn && (
              <ColorPicker
                label={`${label} color`}
                options={OUTFIT_COLORS}
                value={worn.color}
                onPick={(color) =>
                  wearIt(putOn(wear, worn.id, color, worn.fabric))
                }
              />
            )}
            {worn && (
              <Chips
                label={`${label} fabric`}
                options={FABRIC_OPTIONS}
                value={worn.fabric ?? "own"}
                onPick={(id) =>
                  wearIt(
                    putOn(
                      wear,
                      worn.id,
                      worn.color,
                      id === "own" ? undefined : id,
                    ),
                  )
                }
              />
            )}
          </section>
        );
      })}
      <section className="closet-outfits" aria-label="Saved outfits">
        <h3>Saved outfits</h3>
        <form
          className="row"
          onSubmit={(e) => {
            e.preventDefault();
            const next = saveOutfit(closet, name, code);
            if (next !== closet) {
              setCloset(next);
              setName("");
              setNote("");
              playWardrobeSave();
            } else {
              // nothing was saved: an empty name, or a full closet
              setNote(
                name.trim() === ""
                  ? "Give the outfit a name first."
                  : `The closet holds ${MAX_OUTFITS} outfits. Delete one, or reuse a name to replace it.`,
              );
            }
          }}
        >
          <input
            type="text"
            aria-label="Outfit name"
            placeholder="Name this outfit"
            value={name}
            maxLength={MAX_NAME}
            onChange={(e) => setName(e.target.value)}
          />
          <button type="submit" className="chip">
            Save this outfit
          </button>
        </form>
        {note && (
          <p role="status" className="closet-empty">
            {note}
          </p>
        )}
        {closet.outfits.length === 0 ? (
          <p className="closet-empty">
            Nothing saved yet. Up to {MAX_OUTFITS} outfits are kept.
          </p>
        ) : (
          <ul className="closet-saved">
            {closet.outfits.map((o) => (
              <li key={o.name}>
                <button
                  type="button"
                  className="chip"
                  aria-pressed={o.wear === code}
                  aria-label={`Wear ${o.name}`}
                  onClick={() => {
                    if (o.wear === code) return;
                    // a saved outfit may hold garments no longer owned
                    setLook(unlockedLook({ ...look, wear: o.wear }, wardrobe));
                    playWardrobeEquip();
                  }}
                >
                  {o.name}
                </button>
                <button
                  type="button"
                  className="chip"
                  aria-label={`Delete ${o.name}`}
                  onClick={() => {
                    setCloset(deleteOutfit(closet, o.name));
                    setNote("");
                  }}
                >
                  Delete
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
