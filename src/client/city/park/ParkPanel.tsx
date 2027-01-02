// The park's two places in the overlay: at an open farmers market stall,
// the vendor's greeting (src/game/dialogue/produce-vendor.ts), a Chat button
// and, where the stall sells a crop, a Buy button that takes coins and adds a
// bunch to the farm's groceries; and in the dog yard, the button that lets
// your pet off the leash (or leashes it up). The scene (FarmersMarket.tsx,
// DogPark.tsx) writes `parkDesk`; this only reads it.

import { useEffect, useRef, useState, type JSX } from "react";
import {
  CROPS,
  produceFullPayLeft,
  sellProduce,
} from "../../../game/venues/outdoors/farm.ts";
import { earn } from "../../../game/economy/wallet.ts";
import {
  STALLS,
  buyProduce,
  marketPrice,
} from "../../../game/city/events/farmersMarket.ts";
import {
  loadDialogue,
  pickLine,
  type RecentLines,
} from "../../../game/dialogue/pick.ts";
import type { DialogueSituation } from "../../../game/dialogue/types.ts";
import { farmDesk } from "../../rooms/activities/farm/farmSession.ts";
import { playPetSound } from "../../../audio/petSounds.ts";
import { cityHour, cityTimeOfDay } from "../weather/daylight.ts";
import { parkDesk } from "./parkDesk.ts";

/** Stalls visited this session: the second visit is a regular's. */
const visited = new Set<string>();

/** A line to chat about: the weather, the produce or the time of day. */
function chatSituation(): DialogueSituation {
  const options: DialogueSituation[] = ["tapped", "idle", "weather"];
  const hour = cityHour();
  options.push(hour < 12 ? "morning" : "afternoon");
  return options[Math.floor(Math.random() * options.length)];
}

/** The market stall card and the dog-yard leash button; each shows only while its place is in reach. */
export function ParkPanel(): JSX.Element | null {
  const desk = parkDesk.use();
  const { farm, coins } = farmDesk.use();
  const stall = STALLS.find((s) => s.id === desk.stall) ?? null;
  const [line, setLine] = useState("");
  const recent = useRef<RecentLines>([]);
  const say = (situation: DialogueSituation) => {
    // the line banks load lazily; a failed load shows nothing and retries on the next line
    loadDialogue().then(
      () => {
        const picked = pickLine({
          role: "produce-vendor",
          situation,
          context: {
            neighborhood: "uptown",
            venue: "farmers-market",
            time: cityTimeOfDay(),
          },
          rng: Math.random,
          recent: recent.current,
        });
        recent.current = picked.recent;
        setLine(picked.text);
      },
      () => undefined,
    );
  };
  const stallId = stall?.id ?? null;
  useEffect(() => {
    if (!stallId) {
      setLine("");
      return;
    }
    say(visited.has(stallId) ? "greeting-regular" : "greeting-first");
    visited.add(stallId);
    // greet once per stall in reach
  }, [stallId]);

  const crop = stall?.sells ?? null;
  const price = crop ? marketPrice(crop) : 0;
  const now = Date.now();
  const producedToday =
    farm.produce.day === Math.floor(now / 86_400_000) ? farm.produce.sold : 0;
  const fullPayLeft = produceFullPayLeft(farm, now);
  const owned = crop ? farm.groceries[crop] || 0 : 0;
  const buy = () => {
    if (!crop) return;
    const res = buyProduce(farm, coins, crop);
    if (!res) return;
    const next = { farm: res.farm, coins: res.coins };
    // show it at once; the app's save follows (the same path as the farm panel)
    farmDesk.set(next);
    farmDesk.get().commit?.(next, res.coins - coins);
    say("action-ordering");
  };
  const sell = () => {
    if (!crop) return;
    const current = farmDesk.get();
    const res = sellProduce(current.farm, crop, 1, "market", Date.now());
    if (!res) return;
    const next = {
      farm: res.farm,
      coins: earn(current.coins, res.coinsEarned),
    };
    farmDesk.set(next);
    current.commit?.(next, res.coinsEarned);
    say("action-selling");
  };
  return (
    <>
      {stall && (
        <section
          className="park-panel"
          aria-label={`${stall.name}, a farmers market stall`}
          data-produce-sold={producedToday}
        >
          <h3>{stall.name}</h3>
          <p className="park-line">
            <strong>{stall.vendor.name}:</strong> {line}
          </p>
          <div className="park-actions">
            <button type="button" onClick={() => say(chatSituation())}>
              Chat
            </button>
            {crop && (
              <>
                <button type="button" disabled={coins < price} onClick={buy}>
                  Buy {CROPS[crop].name.toLowerCase()}: {price} coins
                </button>
                <button type="button" disabled={owned <= 0} onClick={sell}>
                  Sell {CROPS[crop].name.toLowerCase()}
                </button>
              </>
            )}
          </div>
          {crop && (
            <p className="park-note">
              In your groceries: {owned} · Full price for {fullPayLeft} more
              today
              {coins < price && " (not enough coins)"}
            </p>
          )}
        </section>
      )}
      {desk.inYard && desk.petName && (
        <section className="park-panel park-leash" aria-label="Dog park">
          <button
            type="button"
            onClick={() => {
              if (desk.petKind) playPetSound(desk.petKind, "leash");
              parkDesk.set({ offLeash: !desk.offLeash });
            }}
          >
            {desk.offLeash
              ? `Leash ${desk.petName} up`
              : `Let ${desk.petName} off the leash`}
          </button>
        </section>
      )}
    </>
  );
}
