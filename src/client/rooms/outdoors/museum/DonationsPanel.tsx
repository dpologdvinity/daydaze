// The visitor donation counter: eligible city finds and rare certificates.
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

export function DonationsPanel() {
  const { save, donate } = donationDesk.use();
  useEffect(() => preloadSounds(["museum-donation"]), []);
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
