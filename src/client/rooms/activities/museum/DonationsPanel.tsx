// The visitor donation counter panel: lists the player's eligible city finds
// and rare catch/harvest certificates and lets her donate each once. Opened
// from the museum room (`../Museum.tsx`); the save and the `donate` handler
// come from the App-owned `donationDesk` store, which `useMuseumDonations`
// keeps current.
import { useEffect } from "react";
import {
  DONATION_XP,
  MUSEUM_ITEMS,
  eligibleMuseumItems,
  museumItem,
} from "../../../../game/hobbies/museumDonations.ts";
import { preloadSounds } from "../../../../audio/soundFiles.ts";
import { Panel } from "../../../ui/kit/index.ts";
import { donationDesk } from "./donationDesk.ts";

/** The donation counter. Buttons are disabled until the App binds `donate`. */
export function DonationsPanel() {
  const { save, donate } = donationDesk.use();
  useEffect(() => preloadSounds(["museum-donation"]), []);
  // Eligible (discovered) but not yet donated items.
  const owned = save
    ? eligibleMuseumItems(save).filter(
        (item) => !save.donations.includes(item.id),
      )
    : [];
  return (
    <Panel
      title="Museum donations"
      className="game-panel museum-panel"
      aria-label="Museum donations"
    >
      <p>
        Donated {save?.donations.length ?? 0} / {MUSEUM_ITEMS.length} ·{" "}
        {DONATION_XP} Fame XP per donation
      </p>
      <h3>Ready to donate</h3>
      {owned.length === 0 ? (
        <p>
          Discover city finds or rare catch and harvest certificates to donate
          here.
        </p>
      ) : (
        <ul className="museum-list" aria-label="Owned discoveries">
          {owned.map((item) => (
            <li key={item.id}>
              <button
                type="button"
                disabled={!donate}
                onClick={() => donate?.(item.id)}
              >
                Donate {item.title}
              </button>
            </li>
          ))}
        </ul>
      )}
      <h3>Donated discoveries</h3>
      <ul className="museum-list" aria-label="Donated discoveries">
        {save?.donations.map((id) => (
          <li key={id}>{museumItem(id)?.title}</li>
        ))}
      </ul>
    </Panel>
  );
}
