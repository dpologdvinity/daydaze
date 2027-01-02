// Skyline Supply's produce sell sheet: lets players sell harvested farm crops
// (carrot, tomato, corn, wheat) to the grocer at market prices (1.25x stand
// price, floored), sharing the 12-bunch UTC daily full-pay allowance with the
// farm stand and weekend farmers market. Opened by tapping Tomas by the
// produce counter (../Market.tsx) or clicking the compact "Sell produce" button.

import { useEffect, useRef, useState, type JSX } from "react";
import {
  CROP_IDS,
  CROPS,
  produceFullPayLeft,
  sellProduce,
  type CropId,
} from "../../../../game/venues/outdoors/farm.ts";
import { earn } from "../../../../game/economy/wallet.ts";
import {
  loadDialogue,
  pickLine,
  type RecentLines,
} from "../../../../game/dialogue/pick.ts";
import type { DialogueSituation } from "../../../../game/dialogue/types.ts";
import { cityTimeOfDay } from "../../../city/weather/daylight.ts";
import { Panel } from "../../../ui/kit/index.ts";
import { farmDesk } from "../../activities/farm/farmSession.ts";
import { marketSellDesk } from "./marketDesk.ts";

// UTC day number without importing challenges -> prizes -> rooms (avoids cycles).
const DAY_MS = 86_400_000;
const utcDay = (ms: number): number => Math.floor(ms / DAY_MS);

/** Default stepper selection (one bunch per crop). */
const INITIAL_COUNTS: Record<CropId, number> = {
  carrot: 1,
  tomato: 1,
  corn: 1,
  wheat: 1,
};

/** Clamps a desired sale count to at least 1 and at most `available` (or 1 if empty). */
function clampQty(desired: number, available: number): number {
  if (available <= 0) return 1;
  return Math.max(1, Math.min(desired, available));
}

/** Total harvested bunches across all crops. */
function totalGroceries(groceries: Record<CropId, number>): number {
  return CROP_IDS.reduce((sum, id) => sum + (groceries[id] || 0), 0);
}

/**
 * The produce sell sheet for Skyline Supply. Shows a compact "Sell produce"
 * toggle button while closed and the full crop-selling panel once opened via
 * `marketSellDesk` (tapping Tomas by the produce counter or clicking the button).
 */
export function ProduceSellPanel(): JSX.Element {
  const { farm } = farmDesk.use();
  const { open } = marketSellDesk.use();
  const [counts, setCounts] = useState<Record<CropId, number>>(INITIAL_COUNTS);
  const [line, setLine] = useState<string>("");
  const [message, setMessage] = useState<string>("");
  const recent = useRef<RecentLines>([]);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const say = (situation: DialogueSituation) => {
    // Line banks load lazily; a failed load leaves the line blank and retries next time.
    loadDialogue().then(
      () => {
        if (!mounted.current) return;
        const picked = pickLine({
          role: "grocer",
          situation,
          context: {
            venue: "market",
            neighborhood: "downtown",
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

  useEffect(() => {
    if (!open) return;
    const bagCount = totalGroceries(farmDesk.get().farm.groceries);
    say(bagCount === 0 ? "action-nothing-to-sell" : "greeting-first");
    setMessage("");
    // Greet once each time the sell sheet opens.
  }, [open]);

  const now = Date.now();
  const producedToday =
    farm.produce.day === utcDay(now) ? farm.produce.sold : 0;
  const fullPayLeft = produceFullPayLeft(farm, now);

  if (!open) {
    return (
      <div className="room-game-panel" style={{ padding: "6px" }}>
        <button
          type="button"
          data-produce-sold={producedToday}
          onClick={() => marketSellDesk.set({ open: true })}
        >
          Sell produce
        </button>
      </div>
    );
  }

  const step = (crop: CropId, delta: number) => {
    const available = farm.groceries[crop] || 0;
    setCounts((prev) => ({
      ...prev,
      [crop]: clampQty((prev[crop] ?? 1) + delta, available),
    }));
  };

  const handleSell = (crop: CropId) => {
    const current = farmDesk.get();
    const available = current.farm.groceries[crop] || 0;
    if (available <= 0) return;
    const qty = clampQty(counts[crop] ?? 1, available);
    const res = sellProduce(current.farm, crop, qty, "market", Date.now());
    if (!res) return;
    const next = {
      farm: res.farm,
      coins: earn(current.coins, res.coinsEarned),
    };
    farmDesk.set(next);
    current.commit?.(next, res.coinsEarned);
    setCounts((prev) => ({
      ...prev,
      [crop]: clampQty(qty, res.farm.groceries[crop] || 0),
    }));
    setMessage(
      `Sold ${qty} ${CROPS[crop].name} for ${res.coinsEarned} coins!`,
    );
    say("action-selling");
  };

  return (
    <Panel
      title="Produce Counter"
      className="room-game-panel market-sell-panel"
      role="region"
      aria-label="Sell produce"
      data-produce-sold={producedToday}
      onClose={() => marketSellDesk.set({ open: false })}
      closeLabel="Close produce counter"
    >
      {line && (
        <p style={{ margin: "0 0 6px 0" }}>
          <strong>Tomas:</strong> {line}
        </p>
      )}
      <p style={{ margin: "0 0 8px 0", color: "#ffd166" }}>
        Full price for {fullPayLeft} more today
      </p>
      {message && (
        <p
          role="status"
          style={{ margin: "0 0 8px 0", color: "#52b788" }}
        >
          {message}
        </p>
      )}
      <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
        {CROP_IDS.map((id) => {
          const def = CROPS[id];
          const available = farm.groceries[id] || 0;
          const qty = clampQty(counts[id] ?? 1, available);
          const payout =
            available > 0
              ? (sellProduce(farm, id, qty, "market", now)?.coinsEarned ?? 0)
              : 0;
          return (
            <div
              key={id}
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                gap: "8px",
                background: "rgba(0,0,0,0.5)",
                padding: "6px 10px",
                borderRadius: "4px",
              }}
            >
              <span>
                {def.name}: <strong>{available}</strong>
              </span>
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "6px",
                }}
              >
                <button
                  type="button"
                  disabled={available === 0 || qty <= 1}
                  aria-label={`Decrease ${def.name} count`}
                  onClick={() => step(id, -1)}
                >
                  -
                </button>
                <span aria-label={`${def.name} quantity`}>{qty}</span>
                <button
                  type="button"
                  disabled={available === 0 || qty >= available}
                  aria-label={`Increase ${def.name} count`}
                  onClick={() => step(id, 1)}
                >
                  +
                </button>
                <button
                  type="button"
                  disabled={available === 0}
                  aria-label={`Sell ${def.name}`}
                  onClick={() => handleSell(id)}
                >
                  Sell {qty} ({payout}c)
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </Panel>
  );
}
