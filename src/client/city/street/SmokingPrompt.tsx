// Outdoor smoking spot prompt (18+ only): when the player stands at one of the
// outdoor smoking spots (game/city/street/smokingSpots.ts: boardwalk bench,
// beach fire, rooftop) after dark and is not driving, shows a panel to light a
// joint or take a vape puff. An item from the pouch is used if one is carried
// (`takeFromPouch`); otherwise the button takes a free dose of that kind
// (`take`, effects/high.ts). Both re-check the age tier, so at 13+ nothing
// shows or happens. The smoke visuals are street/SmokeWisps.tsx.

import { Panel } from "../../ui/kit/index.ts";
import { useEffect, useState, type JSX } from "react";
import { activeTier, allows } from "../../../game/core/age.ts";
import type { RoomId } from "../../../game/rooms.ts";
import {
  smokingSpotAt,
  isAfterDark,
  type SmokingSpot,
} from "../../../game/city/street/smokingSpots.ts";
import { cityHour } from "../weather/daylight.ts";
import { playerSpot } from "../../world/playerSpot.ts";
import { driving } from "../../world/driving.ts";
import { pouchDesk, takeFromPouch } from "../../inventory/pouchDesk.ts";
import { take } from "../../effects/high.ts";
import { triggerSmoke } from "../../effects/smokeEffect.ts";
import { ITEMS, itemOf, type ItemId } from "../../../game/economy/inventory.ts";

/** The smoking-spot panel for the current `room`; null away from a spot, in daylight, while driving or below 18+. Polls every 300 ms. */
export function SmokingPrompt({ room }: { room: RoomId }): JSX.Element | null {
  const [spot, setSpot] = useState<SmokingSpot | null>(null);
  const { inventory } = pouchDesk.use();

  useEffect(() => {
    const id = window.setInterval(() => {
      if (!allows(activeTier(), "drugs") || driving.session) {
        setSpot(null);
        return;
      }
      const hour = cityHour();
      if (!isAfterDark(hour)) {
        setSpot(null);
        return;
      }
      const s = smokingSpotAt(room, [playerSpot.x, playerSpot.z]);
      setSpot(s);
    }, 300);
    return () => window.clearInterval(id);
  }, [room]);

  if (!spot) return null;

  // Check inventory for joints or vapes
  const jointItem = ITEMS.find(
    (i) => i.dose === "joint" && (inventory[i.id] ?? 0) > 0,
  )?.id;
  const vapeItem = ITEMS.find(
    (i) => i.dose === "vape" && (inventory[i.id] ?? 0) > 0,
  )?.id;

  // Uses `itemId` from the pouch, or else takes a free `fallbackDose`.
  const handleSmoke = (itemId?: ItemId, fallbackDose?: "joint" | "vape") => {
    // Re-verify eligibility at action time
    if (!allows(activeTier(), "drugs") || driving.session) return;
    const hour = cityHour();
    if (!isAfterDark(hour)) return;
    const currentSpot = smokingSpotAt(room, [playerSpot.x, playerSpot.z]);
    if (!currentSpot) return;

    if (itemId) {
      takeFromPouch(itemId);
    } else if (fallbackDose) {
      if (take(fallbackDose)) {
        triggerSmoke(fallbackDose);
      }
    }
  };

  return (
    <Panel
      title={`Smoking Spot: ${spot.name}`}
      className="game-panel smoking-spot-panel"
      aria-label={`Smoking Spot: ${spot.name}`}
      data-smoking-spot={spot.id}
    >
      <p
        style={{
          fontSize: "0.85rem",
          fontWeight: 600,
          color: "#fff",
          margin: "0 0 0.5rem",
        }}
      >
        {spot.name} (Outdoor smoking area)
      </p>
      <div className="game-row" style={{ alignItems: "center", gap: "0.5rem" }}>
        {jointItem ? (
          <button
            type="button"
            className="drink"
            onClick={() => handleSmoke(jointItem)}
          >
            Light {itemOf(jointItem)?.name}
          </button>
        ) : (
          <button
            type="button"
            className="drink"
            onClick={() => handleSmoke(undefined, "joint")}
          >
            Light a joint
          </button>
        )}
        {vapeItem ? (
          <button
            type="button"
            className="drink"
            onClick={() => handleSmoke(vapeItem)}
          >
            Vape {itemOf(vapeItem)?.name}
          </button>
        ) : (
          <button
            type="button"
            className="drink"
            onClick={() => handleSmoke(undefined, "vape")}
          >
            Take a vape puff
          </button>
        )}
      </div>
    </Panel>
  );
}
