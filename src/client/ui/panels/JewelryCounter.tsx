// Ink & Needle's jewelry case: choose a spot (and side), then a piece, its
// metal and its stone. Gold, rose gold, diamonds and other stones, the
// watches and the statement pieces cost coins; buying one puts it on. The rest
// is free. Purchases go through onBuy; a failed one says why and changes
// nothing.

import { serviceIsOpen } from "../../city/weather/daylight.ts";
import { useState, type JSX } from "react";
import {
  encodeJewelry,
  JEWELRY_GROUPS,
  JEWELRY_SIDES,
  jewelryOf,
  METALS,
  piecesFor,
  refinish,
  slotsFor,
  STONES,
  stoneWorn,
  wearIn,
  type JewelryKind,
  type JewelrySide,
} from "../../../game/avatar/jewelry.ts";
import type { Look } from "../../../game/avatar/look.ts";
import { HAIR_KINDS } from "../../avatar/human/jewelryParts.ts";
import { Chips } from "../controls.tsx";
import {
  jewelId,
  ownsJewel,
  shopItem,
  startFinish,
  type PurchaseResult,
} from "../../../game/economy/shop.ts";

const SAY: Record<Exclude<PurchaseResult, { ok: true }>["reason"], string> = {
  unknown: "That isn't in the case.",
  owned: "You already own that.",
  broke: "Not enough coins for that.",
};

type Part = "piece" | "metal" | "stone";
type Finish = { piece: string; metal: string; stone: string };

/** A price tag, or what you already have of it. */
function tag(part: Part, id: string, wardrobe: readonly string[]): string {
  const price = shopItem(jewelId(part, id))?.price;
  if (price === undefined) return "Free";
  return ownsJewel(part, id, wardrobe) ? "Owned" : `${price} coins`;
}

// the fine jewelry case: hair pieces are free in the mirror, not sold here
const CASE_GROUPS = JEWELRY_GROUPS.filter((g) => !HAIR_KINDS.has(g.id));

/**
 * The jewelry case: pick where it goes, then a piece, metal and stone.
 * Unowned parts are bought as they go on; owned ones are free to wear again,
 * in the dressing room too.
 */
export function JewelryCounter({
  look,
  setLook,
  wardrobe,
  onBuy,
  closed,
}: {
  look: Look;
  setLook: (look: Look) => void;
  wardrobe: readonly string[];
  onBuy: (id: string) => PurchaseResult;
  closed: boolean;
}): JSX.Element {
  const [group, setGroup] = useState<JewelryKind>("lobe");
  const [side, setSide] = useState<JewelrySide>("both");
  const [note, setNote] = useState("");
  const groupInfo = CASE_GROUPS.find((g) => g.id === group);
  const jewelry = jewelryOf(look);
  const slots = slotsFor(group, side);
  // the first piece on a selected slot stands for the finish controls; they
  // stay up while any selected side wears one
  const worn =
    slots.map((slot) => jewelry[slot]).find((w) => w !== null) ?? null;
  const stoned = stoneWorn(jewelry, slots);
  const wear = (next: Finish | null) =>
    setLook({
      ...look,
      jewelry: encodeJewelry(wearIn(jewelry, slots, next)),
    });
  // a new metal or stone keeps each side's own piece
  const finish = (change: { metal?: string; stone?: string }) =>
    setLook({
      ...look,
      jewelry: encodeJewelry(refinish(jewelry, slots, change)),
    });
  // buys a part that isn't owned yet; false when the purchase fails
  const pay = (part: Part, id: string): boolean => {
    if (ownsJewel(part, id, wardrobe)) return true;
    if (!serviceIsOpen("piercing")) return false;
    const r = onBuy(jewelId(part, id));
    if (!r.ok) setNote(SAY[r.reason]);
    return r.ok;
  };
  return (
    <>
      <p className="game-call">Pick a spot, then a piece.</p>
      <Chips
        label="Jewelry spot"
        options={CASE_GROUPS}
        value={group}
        onPick={setGroup}
      />
      {groupInfo && groupInfo.slots.length > 1 && (
        <Chips
          label="Side"
          options={JEWELRY_SIDES}
          value={side}
          onPick={setSide}
        />
      )}
      <ul className="parlor-pieces" aria-label={`${groupInfo?.label} pieces`}>
        {piecesFor(group).map((piece) => (
          <li key={piece.id}>
            <button
              type="button"
              aria-pressed={worn?.piece === piece.id}
              disabled={closed && !ownsJewel("piece", piece.id, wardrobe)}
              onClick={() => {
                if (!pay("piece", piece.id)) return;
                const { metal, stone } = startFinish(
                  wardrobe,
                  worn,
                  piece.stone,
                );
                wear({ piece: piece.id, metal, stone });
                setNote(`${piece.label} on.`);
              }}
            >
              <span>{piece.label}</span>
              <span>
                {worn?.piece === piece.id
                  ? "Wearing"
                  : tag("piece", piece.id, wardrobe)}
              </span>
            </button>
          </li>
        ))}
      </ul>
      {worn && (
        <>
          <ul className="parlor-pieces" aria-label="Metal">
            {METALS.map((m) => (
              <li key={m.id}>
                <button
                  type="button"
                  aria-pressed={worn.metal === m.id}
                  disabled={closed && !ownsJewel("metal", m.id, wardrobe)}
                  onClick={() => {
                    if (!pay("metal", m.id)) return;
                    finish({ metal: m.id });
                    setNote(`${m.label}.`);
                  }}
                >
                  <span>{m.label}</span>
                  <span>{tag("metal", m.id, wardrobe)}</span>
                </button>
              </li>
            ))}
          </ul>
          {stoned && (
            <ul className="parlor-pieces" aria-label="Stone">
              {STONES.map((s) => (
                <li key={s.id}>
                  <button
                    type="button"
                    aria-pressed={stoned.stone === s.id}
                    disabled={closed && !ownsJewel("stone", s.id, wardrobe)}
                    onClick={() => {
                      if (!pay("stone", s.id)) return;
                      finish({ stone: s.id });
                      setNote(`${s.label}.`);
                    }}
                  >
                    <span>{s.label}</span>
                    <span>{tag("stone", s.id, wardrobe)}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          <button
            type="button"
            className="game-leave"
            onClick={() => {
              wear(null);
              setNote("Taken off.");
            }}
          >
            Take it off
          </button>
        </>
      )}
      <p className="game-call" role="status">
        {note}
      </p>
    </>
  );
}
