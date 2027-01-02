// The Sunny Acres Farm HUD panel, in four tabs: plot actions (plant, water,
// harvest), farm stand sales, animal feeding and crop mastery. All state and
// actions come from ./farmSession.ts; growth and prices are in
// src/game/venues/outdoors/farm.ts. Styling is inline, matching the panel's
// one-off look.

import { Panel } from "../../../ui/kit/index.ts";
import { CropMasteryList } from "../../../ui/panels/CropMasteryList.tsx";
import { useState, type JSX } from "react";
import {
  CROP_IDS,
  CROPS,
  FARM_SPECIES,
  plotGrowth,
  produceFullPayLeft,
  sellProduce,
  type CropId,
} from "../../../../game/venues/outdoors/farm.ts";
import { dayOf } from "../../../../game/economy/challenges.ts";
import { readFlags } from "../../../flags.ts";
import { useFarmState } from "./farmSession.ts";

/** The farm panel: tabs for plots, stand, pastures and mastery, with a status message for the last action. */
export function FarmPanel(props: {
  /** Override `?debug=1` to show the skip/ripen buttons (used by unit tests). */
  debug?: boolean;
}): JSX.Element {
  const debug = props.debug ?? readFlags().debug;
  const {
    farm,
    coins,
    plant,
    water,
    harvest,
    sell,
    eat,
    feed,
    skipTime,
    ripen,
  } = useFarmState();
  const [activeTab, setActiveTab] = useState<
    "plots" | "stand" | "animals" | "mastery"
  >("plots");
  const [selectedCrop, setSelectedCrop] = useState<CropId>("carrot");
  const [message, setMessage] = useState<string>("");
  // re-read each render; the session re-renders every second
  const now = Date.now();
  const producedToday = farm.produce.day === dayOf(now) ? farm.produce.sold : 0;
  const fullPayLeft = produceFullPayLeft(farm, now);

  // each handler sets the message only when the action worked (the session
  // returns false or null otherwise)
  const handlePlant = (plotIndex: number) => {
    const cost = CROPS[selectedCrop].seedPrice;
    if (coins < cost) {
      setMessage(`Need ${cost} coins to buy ${CROPS[selectedCrop].name} seed!`);
      return;
    }
    const ok = plant(plotIndex, selectedCrop);
    if (ok) {
      setMessage(
        `Planted ${CROPS[selectedCrop].name} on Plot ${plotIndex + 1}!`,
      );
    }
  };

  const handleWater = (plotIndex: number) => {
    const ok = water(plotIndex);
    if (ok) {
      setMessage(`Watered Plot ${plotIndex + 1}! It has begun growing.`);
    }
  };

  const handleHarvest = (plotIndex: number) => {
    const res = harvest(plotIndex);
    if (res) {
      setMessage(
        `Harvested ${res.yieldCount} ${CROPS[res.crop].name}! Added to groceries.${res.rare ? ` Rare find: ${CROPS[res.crop].rareName}!` : ""}`,
      );
    }
  };

  const handleSell = (crop: CropId) => {
    const count = farm.groceries[crop] || 0;
    if (count <= 0) return;
    const earned = sell(crop, count);
    if (earned !== null) {
      setMessage(`Sold ${count} ${CROPS[crop].name} for ${earned} coins!`);
    }
  };

  const handleEat = (crop: CropId) => {
    if (eat(crop)) {
      setMessage(`Ate 1 ${CROPS[crop].name}. Yum!`);
    }
  };

  // feeding always reads as success here; the session's heart result is not shown
  const handleFeed = (animal: string) => {
    feed(animal);
    setMessage(`You fed the ${animal}! ❤️`);
  };

  return (
    <Panel
      title="Sunny Acres Farm"
      className="room-game-panel farm-panel"
      role="region"
      aria-label="Sunny Acres Farm"
      data-produce-sold={producedToday}
    >
      <div
        className="farm-tabs"
        role="group"
        aria-label="Farm options"
        style={{ display: "flex", flexWrap: "wrap", gap: "6px" }}
      >
        <button
          type="button"
          aria-pressed={activeTab === "plots"}
          onClick={() => setActiveTab("plots")}
        >
          Crops & Plots
        </button>
        <button
          type="button"
          aria-pressed={activeTab === "stand"}
          onClick={() => setActiveTab("stand")}
        >
          Farm Stand
        </button>
        <button
          type="button"
          aria-pressed={activeTab === "animals"}
          onClick={() => setActiveTab("animals")}
        >
          Pastures
        </button>
        <button
          type="button"
          aria-pressed={activeTab === "mastery"}
          onClick={() => setActiveTab("mastery")}
        >
          Mastery
        </button>
      </div>

      {message && (
        <p
          className="farm-message"
          role="status"
          style={{ margin: "4px 0", color: "#ffd166" }}
        >
          {message}
        </p>
      )}

      {activeTab === "mastery" && (
        <CropMasteryList ids={CROP_IDS} crops={CROPS} mastery={farm.mastery} />
      )}
      {activeTab === "plots" && (
        <div className="farm-plots-section">
          <div
            className="seed-selector"
            style={{
              display: "flex",
              flexWrap: "wrap",
              alignItems: "center",
              gap: "6px",
              marginBottom: "8px",
            }}
          >
            <span>Seed:</span>
            {CROP_IDS.map((id) => (
              <button
                key={id}
                type="button"
                className={`seed-btn ${selectedCrop === id ? "active" : ""}`}
                aria-pressed={selectedCrop === id}
                onClick={() => setSelectedCrop(id)}
              >
                {CROPS[id].name} ({CROPS[id].seedPrice}c)
              </button>
            ))}
          </div>

          <div
            className="plots-grid"
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
              gap: "8px",
            }}
          >
            {farm.plots.map((plot, i) => {
              const growth = plotGrowth(plot, now);
              return (
                <div
                  key={i}
                  className="farm-plot-card"
                  data-plot-index={i}
                  data-crop={plot.crop ?? "none"}
                  data-crop-stage={growth.stage}
                  data-plot-ready={growth.ready}
                  style={{
                    minWidth: 0,
                    background: "rgba(0,0,0,0.6)",
                    padding: "8px",
                    borderRadius: "6px",
                    border: growth.ready
                      ? "2px solid #52b788"
                      : "1px solid #444",
                  }}
                >
                  <p style={{ margin: "0 0 4px 0", fontWeight: "bold" }}>
                    Plot {i + 1}
                  </p>
                  {/* empty soil, or planted: dry until watered, then growing, then ripe */}
                  {plot.crop === null ? (
                    <div>
                      <p style={{ margin: "0 0 4px 0", color: "#aaa" }}>
                        Empty Soil
                      </p>
                      <button
                        type="button"
                        onClick={() => handlePlant(i)}
                        aria-label={`Plant ${CROPS[selectedCrop].name} on plot ${i + 1}`}
                      >
                        Plant {CROPS[selectedCrop].name}
                      </button>
                    </div>
                  ) : (
                    <div>
                      <p style={{ margin: "0 0 2px 0", color: "#ffd166" }}>
                        {CROPS[plot.crop].name}
                      </p>
                      {plot.wateredAt === null ? (
                        <div>
                          <p style={{ margin: "0 0 4px 0", color: "#e76f51" }}>
                            Dry soil
                          </p>
                          <button
                            type="button"
                            onClick={() => handleWater(i)}
                            aria-label={`Water plot ${i + 1}`}
                          >
                            Water plot
                          </button>
                        </div>
                      ) : growth.ready ? (
                        <div>
                          <p style={{ margin: "0 0 4px 0", color: "#52b788" }}>
                            Ripe & Ready!
                          </p>
                          <button
                            type="button"
                            onClick={() => handleHarvest(i)}
                            aria-label={`Harvest plot ${i + 1}`}
                            style={{
                              background: "#52b788",
                              color: "#fff",
                              fontWeight: "bold",
                            }}
                          >
                            Harvest
                          </button>
                        </div>
                      ) : (
                        <div>
                          <p style={{ margin: "0 0 2px 0", color: "#48cae4" }}>
                            Stage {growth.stage}/4 (
                            {Math.round(growth.progress * 100)}%)
                          </p>
                          <div
                            style={{
                              width: "100%",
                              background: "#333",
                              height: "6px",
                              borderRadius: "3px",
                              overflow: "hidden",
                            }}
                          >
                            <div
                              style={{
                                width: `${Math.round(growth.progress * 100)}%`,
                                height: "100%",
                                background: "#48cae4",
                              }}
                            />
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {debug && (
            <div
              style={{
                marginTop: "12px",
                display: "flex",
                flexWrap: "wrap",
                gap: "8px",
              }}
            >
              <button
                type="button"
                className="debug-skip-btn"
                onClick={() => skipTime(60)}
                aria-label="Debug: Skip 60s"
                style={{ fontSize: "11px", opacity: 0.8 }}
              >
                Skip 60s (Debug)
              </button>
              <button
                type="button"
                onClick={() => skipTime(120)}
                aria-label="Debug: Skip 120s"
                style={{ fontSize: "11px", opacity: 0.8 }}
              >
                Skip 120s (Debug)
              </button>
              <button
                type="button"
                onClick={() => ripen()}
                aria-label="Debug: Ripen crops"
                style={{ fontSize: "11px", opacity: 0.8 }}
              >
                Ripen crops (Debug)
              </button>
            </div>
          )}
        </div>
      )}

      {activeTab === "stand" && (
        <div className="farm-stand-section">
          <p style={{ margin: "0 0 4px 0" }}>
            Fresh harvest in your basket. Save some to eat or sell at a market
            for more.
          </p>
          <p style={{ margin: "0 0 8px 0", color: "#ffd166" }}>
            Full price for {fullPayLeft} more today
          </p>
          <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
            {CROP_IDS.map((id) => {
              const count = farm.groceries[id] || 0;
              const def = CROPS[id];
              const payout =
                count > 0
                  ? (sellProduce(farm, id, count, "stand", now)?.coinsEarned ??
                    0)
                  : 0;
              const unitPrice =
                fullPayLeft > 0 ? def.sellPrice : Math.floor(def.sellPrice / 2);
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
                    {def.name}: <strong>{count}</strong> ({unitPrice}c each
                    {fullPayLeft === 0 ? ", half pay" : ""})
                  </span>
                  <div style={{ display: "flex", gap: "6px" }}>
                    <button
                      type="button"
                      disabled={count === 0}
                      onClick={() => handleEat(id)}
                      aria-label={`Eat ${def.name}`}
                    >
                      Eat
                    </button>
                    <button
                      type="button"
                      disabled={count === 0}
                      onClick={() => handleSell(id)}
                      aria-label={`Sell all ${def.name}`}
                    >
                      Sell all ({payout}c)
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {activeTab === "animals" && (
        <div className="farm-animals-section">
          <p style={{ margin: "0 0 8px 0" }}>
            Pasture animals wander their pens. Feed them treats:
          </p>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "1fr 1fr",
              gap: "8px",
            }}
          >
            {FARM_SPECIES.map((animal) => (
              <div
                key={animal}
                style={{
                  background: "rgba(0,0,0,0.5)",
                  padding: "8px",
                  borderRadius: "6px",
                  textAlign: "center",
                }}
              >
                <p
                  style={{
                    margin: "0 0 4px 0",
                    textTransform: "capitalize",
                    fontWeight: "bold",
                  }}
                >
                  {animal}
                </p>
                <button
                  type="button"
                  onClick={() => handleFeed(animal)}
                  aria-label={`Feed ${animal}`}
                >
                  Feed treat 🍎
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </Panel>
  );
}
