// The home catalog inside the apartment's ordinary decorating panel. The free
// apartment is the real preview; house and penthouse plans are labeled concepts.
import { useState } from "react";
import type { SaveV1 } from "../../../game/save.ts";
import { HOME_GRID } from "../../../game/home/decor.ts";
import {
  PROPERTY_IDS,
  propertyOffer,
} from "../../../game/home/propertyCatalog.ts";

const NAMES = {
  apartment: "Your own apartment",
  house: "Garden house",
  penthouse: "Skyline penthouse",
};

/** Compare the owned apartment and planned properties against the current wallet. */
export function PropertyCatalog({
  save,
  ready,
  onPurchase,
}: {
  save: SaveV1;
  ready: boolean;
  onPurchase: () => void;
}) {
  const [selected, setSelected] =
    useState<(typeof PROPERTY_IDS)[number]>("apartment");
  const [confirm, setConfirm] = useState(false);
  const offer = propertyOffer(selected, save);
  return (
    <details className="property-catalog">
      <summary>
        Property catalog {save.holdings?.apartment ? "· Owner" : ""}
      </summary>
      <p>
        Your starter home is always free to enter and decorate. Earn coins from
        jobs and games to work toward ownership.
      </p>
      <div className="property-tiers">
        {PROPERTY_IDS.map((id) => (
          <button
            key={id}
            type="button"
            aria-pressed={selected === id}
            onClick={() => {
              setSelected(id);
              setConfirm(false);
            }}
          >
            {NAMES[id]} · {propertyOffer(id, save).price.toLocaleString()} coins
          </button>
        ))}
      </div>
      <h3>{NAMES[selected]}</h3>
      {selected === "apartment" ? (
        <>
          <div
            className="property-floor property-floor-apartment"
            role="img"
            aria-label="Apartment decorating floor plan, eight by six one-meter cells with back windows"
          >
            <span>Back windows</span>
            <span>
              {HOME_GRID.columns} × {HOME_GRID.rows} m decorating floor
            </span>
          </div>
          <p>
            Own the home you already use and unlock a corner sofa, neon wall
            sign and round rug for your furniture stash, plus 100 Hustle XP.
          </p>
        </>
      ) : (
        <>
          <div
            className="property-floor property-floor-concept"
            role="img"
            aria-label={
              selected === "house"
                ? "Concept plan: living room, bedroom, kitchen and garden"
                : "Concept plan: lounge, bedroom, dressing room and skyline terrace"
            }
          >
            {selected === "house" ? (
              <>
                <span>Living room</span>
                <span>Bedroom</span>
                <span>Kitchen</span>
                <span>Garden</span>
              </>
            ) : (
              <>
                <span>Lounge</span>
                <span>Bedroom</span>
                <span>Dressing room</span>
                <span>Skyline terrace</span>
              </>
            )}
          </div>
          <p>
            Concept preview · the layout and purchase will become available when
            the destination is built.
          </p>
        </>
      )}
      <label>
        {offer.owned
          ? "Owned"
          : offer.remaining
            ? `${offer.remaining.toLocaleString()} coins to go`
            : "Savings goal reached"}
        <progress value={offer.price - offer.remaining} max={offer.price} />
      </label>
      <p>Wallet: {save.coins.toLocaleString()} coins</p>
      {selected === "apartment" &&
        !offer.owned &&
        (confirm && offer.canBuy && ready ? (
          <div>
            <button
              type="button"
              onClick={() => {
                setConfirm(false);
                onPurchase();
              }}
            >
              Confirm {offer.price.toLocaleString()} coin purchase
            </button>
            <button type="button" onClick={() => setConfirm(false)}>
              Cancel
            </button>
          </div>
        ) : (
          <button
            type="button"
            disabled={!offer.canBuy || !ready}
            onClick={() => setConfirm(true)}
          >
            Buy apartment
          </button>
        ))}
      {selected === "apartment" && offer.owned && (
        <p role="status">Your owner furnishings are ready to place below.</p>
      )}
    </details>
  );
}
