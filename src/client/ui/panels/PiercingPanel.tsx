// Ink & Needle's counters: the piercing counter (choose a spot, then buy or put
// in a piece of jewelry, or take one out) and, on the other tab, the jewelry
// case (JewelryCounter.tsx). Purchases go through onBuy; failed purchases show
// a reason and leave the look as it was. Both counters stop buying while the
// shop is closed (`useServiceStatus("piercing")`) but let you wear owned pieces.
// Mounted by `hud/Overlay.tsx` in the Ink & Needle room.

import {
  serviceIsOpen,
  useServiceStatus,
} from "../../city/weather/daylight.ts";
import { Panel } from "../kit/index.ts";
import { onRadioKeyDown } from "../controls.tsx";
import { lazy, useState, type JSX } from "react";
import {
  PIERCING_SPOTS,
  PIERCING_STYLES,
  piercingsOf,
  type Look,
  type PiercingSpot,
} from "../../../game/avatar/look.ts";
import {
  itemsIn,
  pierce,
  type PurchaseResult,
} from "../../../game/economy/shop.ts";
import { Chips } from "../controls.tsx";
import { LazyPanel } from "../hud/ReloadBoundary.tsx";

// The jewelry case loads only when its tab is first opened.
const JewelryCounter = lazy(() =>
  import("./JewelryCounter.tsx").then((m) => ({ default: m.JewelryCounter })),
);

/** The two tabs of the panel. */
const COUNTERS = [
  { id: "piercing", label: "Piercings" },
  { id: "jewelry", label: "Jewelry case" },
] as const;

// The message for each way a purchase can fail.
const SAY: Record<Exclude<PurchaseResult, { ok: true }>["reason"], string> = {
  unknown: "That piece isn't in the case.",
  owned: "You already own that piece.",
  broke: "Not enough coins for that piece.",
};

/** Ink & Needle's two counters: piercings, and the jewelry case. */
export function PiercingPanel(props: {
  look: Look;
  setLook: (look: Look) => void;
  wardrobe: readonly string[];
  onBuy: (id: string) => PurchaseResult;
}): JSX.Element {
  // The closed-sign message (null while open); passed down as a boolean.
  const closed = useServiceStatus("piercing");
  const [tab, setTab] = useState<(typeof COUNTERS)[number]["id"]>("piercing");
  return (
    <Panel
      title={tab === "piercing" ? "Piercing counter" : "Jewelry case"}
      className="game-panel parlor-panel"
      aria-label={tab === "piercing" ? "Piercing counter" : "Jewelry case"}
    >
      {closed && <p role="status">{closed}</p>}
      <Chips label="Counter" options={COUNTERS} value={tab} onPick={setTab} />
      {tab === "piercing" ? (
        <Piercings {...props} closed={!!closed} />
      ) : (
        <LazyPanel>
          <JewelryCounter {...props} closed={!!closed} />
        </LazyPanel>
      )}
    </Panel>
  );
}

/**
 * The piercing counter: pick a spot, then a piece of fine jewelry. Pieces
 * you don't own are bought and put in; ones you own go in for free, and
 * can be worn from the dressing room too.
 */
function Piercings({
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
  // The chosen body spot and the status line.
  const [spot, setSpot] = useState<PiercingSpot>("nose");
  const [note, setNote] = useState("");
  // The style id worn at that spot ("none" when empty).
  const worn = piercingsOf(look)[spot];
  // Display name of a piercing style id (falls back to the id).
  const label = (id: string) =>
    PIERCING_STYLES.find((s) => s.id === id)?.label ?? id;
  return (
    <>
      <p className="game-call">Pick a spot, then a piece.</p>
      <div className="parlor-spots" role="radiogroup" aria-label="Spot">
        {PIERCING_SPOTS.map((s, idx) => (
          <button
            key={s.id}
            type="button"
            role="radio"
            aria-checked={s.id === spot}
            tabIndex={s.id === spot ? 0 : -1}
            onClick={() => setSpot(s.id)}
            onKeyDown={(e) => onRadioKeyDown(e, PIERCING_SPOTS, idx, setSpot)}
          >
            {s.label}
          </button>
        ))}
      </div>
      <ul className="parlor-pieces">
        {itemsIn("piercing")
          .filter((item) => item.slot === "piercing")
          .map((item) => {
            const owned = wardrobe.includes(item.id);
            const on = worn === item.id;
            return (
              <li key={item.id}>
                <button
                  type="button"
                  aria-pressed={on}
                  disabled={!owned && closed}
                  onClick={() => {
                    if (!owned) {
                      // re-check at click time: the shop may have closed since render
                      if (!serviceIsOpen("piercing")) return;
                      const r = onBuy(item.id);
                      if (!r.ok) return setNote(SAY[r.reason]);
                    }
                    setLook(pierce(look, spot, item.id));
                    setNote(
                      `${label(item.id)} in your ${spot === "brow" ? "eyebrow" : spot === "navel" ? "belly button" : spot}!`,
                    );
                  }}
                >
                  <span>{label(item.id)}</span>
                  <span>
                    {owned ? (on ? "Wearing" : "Owned") : `${item.price} coins`}
                  </span>
                </button>
              </li>
            );
          })}
      </ul>
      {worn !== "none" && (
        <button
          type="button"
          className="game-leave"
          onClick={() => {
            setLook(pierce(look, spot, "none"));
            setNote("Taken out.");
          }}
        >
          Take it out
        </button>
      )}
      <p className="game-call" role="status">
        {note}
      </p>
    </>
  );
}
