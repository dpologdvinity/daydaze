// Apartment Houseplants & Botanical Journal panel (13+-safe).
// Three tabs: Shelf (water, change pot, move light spot, take cutting, enter
// club show, adopt seedling), Propagate (pot cuttings or exchange duplicates
// with the plant club), and Journal (species, rare cultivar conditions, and
// progress badges). Every rule delegates to `src/game/hobbies/houseplants.ts`.

import { useState, type JSX } from "react";
import { useHouseplantClock } from "./session.ts";
import { Panel } from "../../../ui/kit/index.ts";
import {
  HOUSEPLANT_LIGHTS,
  HOUSEPLANT_LIGHT_IDS,
  HOUSEPLANT_POTS,
  HOUSEPLANT_POT_IDS,
  HOUSEPLANT_SPECIES,
  HOUSEPLANT_SPECIES_IDS,
  MAX_SHELF_PLANTS,
  acquirePlant,
  canPropagate,
  changePlantLight,
  changePlantPot,
  exchangeCutting,
  isHouseplantLightId,
  isHouseplantPotId,
  journalProgress,
  plantGrowth,
  potCutting,
  submitPlantShowEntry,
  takeCutting,
  waterPlant,
  type HouseplantLightId,
  type HouseplantPotId,
  type HouseplantSave,
  type HouseplantSpeciesId,
} from "../../../../game/hobbies/houseplants.ts";
import { playApartmentCue } from "../apartmentAudio.ts";

export function HouseplantPanel({
  houseplants,
  coins,
  onUpdate,
  onClose,
}: {
  houseplants: HouseplantSave;
  coins: number;
  onUpdate: (
    next: HouseplantSave,
    coinCost: number,
    expected: HouseplantSave,
  ) => void;
  onClose: () => void;
}): JSX.Element {
  const [tab, setTab] = useState<"shelf" | "propagate" | "journal">("shelf");
  const [potChoice, setPotChoice] = useState<HouseplantPotId>("ceramic");
  const [lightChoice, setLightChoice] = useState<HouseplantLightId>("filtered");
  const [note, setNote] = useState("");
  const now = useHouseplantClock();
  const progress = journalProgress(houseplants);

  const handleWater = (id: string, name: string) => {
    const next = waterPlant(houseplants, id, Date.now());
    if (!next) return;
    onUpdate(next, 0, houseplants);
    playApartmentCue("switch");
    const updated = next.plants.find((p) => p.id === id);
    const rareNote = updated?.rare
      ? ` Rare cultivar discovered: ${HOUSEPLANT_SPECIES[updated.species].rareName}!`
      : "";
    setNote(`Watered ${name}.${rareNote}`);
  };

  const handleCut = (id: string, name: string) => {
    const res = takeCutting(houseplants, id, Date.now());
    if (!res) {
      setNote(`${name} needs a new growth stage before another cutting.`);
      return;
    }
    onUpdate(res.state, 0, houseplants);
    playApartmentCue("move");
    setNote(`Took a cutting from ${name} for the propagation tray.`);
  };

  const handlePotChange = (id: string, pot: HouseplantPotId) => {
    const next = changePlantPot(houseplants, id, pot);
    if (!next) return;
    onUpdate(next, 0, houseplants);
    playApartmentCue("place");
    setNote(`Repotted into ${HOUSEPLANT_POTS[pot].label}.`);
  };

  const handleLightChange = (id: string, light: HouseplantLightId) => {
    const next = changePlantLight(houseplants, id, light);
    if (!next) return;
    onUpdate(next, 0, houseplants);
    playApartmentCue("move");
    setNote(`Moved to ${HOUSEPLANT_LIGHTS[light].label}.`);
  };

  const handleShow = (id: string, name: string) => {
    const res = submitPlantShowEntry(houseplants, id, Date.now());
    if (!res) {
      setNote("Only mature plants not yet entered can join the club show.");
      return;
    }
    onUpdate(res.state, 0, houseplants);
    playApartmentCue("place");
    setNote(
      `Entered ${name} in the plant club show (score ${res.entry.score}).`,
    );
  };

  const handleAdopt = (species: HouseplantSpeciesId) => {
    const def = HOUSEPLANT_SPECIES[species];
    if (coins < def.cost) {
      setNote(`Need ${def.cost} coins for ${def.name}.`);
      return;
    }
    const res = acquirePlant(
      houseplants,
      species,
      potChoice,
      lightChoice,
      Date.now(),
    );
    if (!res) {
      setNote(`Greenhouse shelf is full (${MAX_SHELF_PLANTS} max).`);
      return;
    }
    onUpdate(res.state, res.cost, houseplants);
    playApartmentCue("place");
    setNote(`Added ${def.name} to your indoor greenhouse.`);
  };

  const handlePotCutting = (
    cuttingId: string,
    species: HouseplantSpeciesId,
  ) => {
    const next = potCutting(
      houseplants,
      cuttingId,
      potChoice,
      lightChoice,
      Date.now(),
    );
    if (!next) {
      setNote(`Greenhouse shelf is full (${MAX_SHELF_PLANTS} max).`);
      return;
    }
    onUpdate(next, 0, houseplants);
    playApartmentCue("place");
    setNote(`Potted ${HOUSEPLANT_SPECIES[species].name} cutting!`);
  };

  const handleExchange = (
    cuttingId: string,
    currentSpecies: HouseplantSpeciesId,
  ) => {
    const idx = HOUSEPLANT_SPECIES_IDS.indexOf(currentSpecies);
    const target =
      HOUSEPLANT_SPECIES_IDS[(idx + 1) % HOUSEPLANT_SPECIES_IDS.length];
    const next = exchangeCutting(houseplants, cuttingId, target, Date.now());
    if (!next) return;
    onUpdate(next, 0, houseplants);
    playApartmentCue("switch");
    setNote(
      `Exchanged cutting for a ${HOUSEPLANT_SPECIES[target].name} cutting.`,
    );
  };

  return (
    <Panel
      title="Houseplants & journal"
      className="home-panel houseplant-panel"
      aria-label="Houseplants & journal"
      data-houseplants-panel="true"
    >
      <div className="game-tabs" role="group" aria-label="Houseplant views">
        <button
          type="button"
          aria-pressed={tab === "shelf"}
          onClick={() => setTab("shelf")}
        >
          Shelf ({houseplants.plants.length}/{MAX_SHELF_PLANTS})
        </button>
        <button
          type="button"
          aria-pressed={tab === "propagate"}
          onClick={() => setTab("propagate")}
        >
          Propagate ({houseplants.cuttings.length})
        </button>
        <button
          type="button"
          aria-pressed={tab === "journal"}
          onClick={() => setTab("journal")}
        >
          Journal ({progress.speciesFound}/{progress.speciesTotal})
        </button>
        <button type="button" onClick={onClose}>
          Close
        </button>
      </div>

      {note && (
        <p role="status" className="home-note" style={{ color: "#74c69d" }}>
          {note}
        </p>
      )}

      {tab === "shelf" && (
        <div style={{ display: "grid", gap: "8px", marginTop: "6px" }}>
          <p style={{ margin: 0, fontSize: "0.78rem", color: "#cfc8d8" }}>
            Plants never die while you are away—dry soil simply pauses growth
            until watered.
          </p>
          {houseplants.plants.map((plant) => {
            const def = HOUSEPLANT_SPECIES[plant.species];
            const g = plantGrowth(plant, now);
            const entered = houseplants.showEntries.some(
              (e) => e.plantId === plant.id,
            );
            return (
              <div
                key={plant.id}
                data-plant-id={plant.id}
                style={{
                  background: "rgba(18, 28, 22, 0.8)",
                  border: plant.rare
                    ? "1px solid #ffd166"
                    : "1px solid #355240",
                  borderRadius: "6px",
                  padding: "8px",
                }}
              >
                <p
                  style={{
                    margin: "0 0 2px 0",
                    fontWeight: "bold",
                    fontSize: "0.85rem",
                  }}
                >
                  {def.name}
                  {plant.rare ? ` · ${def.rareName}` : ""}
                </p>
                <p
                  style={{
                    margin: "0 0 6px 0",
                    fontSize: "0.74rem",
                    color: "#b7e4c7",
                  }}
                >
                  Stage {g.stage}/4 ({Math.round(g.progress * 100)}%) ·{" "}
                  {g.dry ? "Paused (dry)" : "Moist"} ·{" "}
                  {HOUSEPLANT_POTS[plant.pot].label} ·{" "}
                  {HOUSEPLANT_LIGHTS[plant.light].label}
                </p>
                <div style={{ display: "flex", flexWrap: "wrap", gap: "4px" }}>
                  <button
                    type="button"
                    onClick={() => handleWater(plant.id, def.name)}
                    aria-label={`Water ${def.name}`}
                  >
                    Water
                  </button>
                  <button
                    type="button"
                    disabled={!canPropagate(plant, now)}
                    onClick={() => handleCut(plant.id, def.name)}
                    aria-label={`Take cutting from ${def.name}`}
                  >
                    Cut
                  </button>
                  {g.mature && !entered && (
                    <button
                      type="button"
                      onClick={() => handleShow(plant.id, def.name)}
                      aria-label={`Enter ${def.name} in show`}
                    >
                      Club show
                    </button>
                  )}
                  <select
                    aria-label={`Pot for ${def.name}`}
                    value={plant.pot}
                    onChange={(e) => {
                      const val = e.target.value;
                      if (isHouseplantPotId(val)) {
                        handlePotChange(plant.id, val);
                      }
                    }}
                  >
                    {HOUSEPLANT_POT_IDS.map((pid) => (
                      <option key={pid} value={pid}>
                        {HOUSEPLANT_POTS[pid].label}
                      </option>
                    ))}
                  </select>
                  <select
                    aria-label={`Light for ${def.name}`}
                    value={plant.light}
                    onChange={(e) => {
                      const val = e.target.value;
                      if (isHouseplantLightId(val)) {
                        handleLightChange(plant.id, val);
                      }
                    }}
                  >
                    {HOUSEPLANT_LIGHT_IDS.map((lid) => (
                      <option key={lid} value={lid}>
                        {HOUSEPLANT_LIGHTS[lid].label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            );
          })}

          {houseplants.plants.length < MAX_SHELF_PLANTS && (
            <fieldset style={{ marginTop: "4px" }}>
              <legend>Add seedling</legend>
              <div
                style={{
                  display: "flex",
                  gap: "6px",
                  flexWrap: "wrap",
                  marginBottom: "6px",
                }}
              >
                <select
                  aria-label="New plant pot"
                  value={potChoice}
                  onChange={(e) => {
                    const val = e.target.value;
                    if (isHouseplantPotId(val)) setPotChoice(val);
                  }}
                >
                  {HOUSEPLANT_POT_IDS.map((pid) => (
                    <option key={pid} value={pid}>
                      {HOUSEPLANT_POTS[pid].label}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="New plant light"
                  value={lightChoice}
                  onChange={(e) => {
                    const val = e.target.value;
                    if (isHouseplantLightId(val)) setLightChoice(val);
                  }}
                >
                  {HOUSEPLANT_LIGHT_IDS.map((lid) => (
                    <option key={lid} value={lid}>
                      {HOUSEPLANT_LIGHTS[lid].label}
                    </option>
                  ))}
                </select>
              </div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: "4px" }}>
                {HOUSEPLANT_SPECIES_IDS.map((sid) => {
                  const def = HOUSEPLANT_SPECIES[sid];
                  return (
                    <button
                      key={sid}
                      type="button"
                      onClick={() => handleAdopt(sid)}
                    >
                      {def.name.split(" ")[0]} ({def.cost}c)
                    </button>
                  );
                })}
              </div>
            </fieldset>
          )}
        </div>
      )}

      {tab === "propagate" && (
        <div style={{ display: "grid", gap: "8px", marginTop: "6px" }}>
          <p style={{ margin: 0, fontSize: "0.78rem", color: "#cfc8d8" }}>
            Pot cuttings into open shelf slots or swap spares at the plant club
            exchange.
          </p>
          {houseplants.cuttings.length === 0 ? (
            <p
              style={{ margin: "6px 0", fontSize: "0.8rem", color: "#a8a2b5" }}
            >
              No cuttings yet. Water a plant to stage 2+ and choose Cut.
            </p>
          ) : (
            houseplants.cuttings.map((cutting) => {
              const def = HOUSEPLANT_SPECIES[cutting.species];
              return (
                <div
                  key={cutting.id}
                  style={{
                    background: "rgba(18, 28, 22, 0.8)",
                    border: "1px solid #355240",
                    borderRadius: "6px",
                    padding: "8px",
                  }}
                >
                  <p
                    style={{
                      margin: "0 0 4px 0",
                      fontWeight: "bold",
                      fontSize: "0.82rem",
                    }}
                  >
                    {def.name} cutting
                    {cutting.parentRare ? " (rare parent)" : ""}
                  </p>
                  <div
                    style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}
                  >
                    <button
                      type="button"
                      disabled={houseplants.plants.length >= MAX_SHELF_PLANTS}
                      onClick={() =>
                        handlePotCutting(cutting.id, cutting.species)
                      }
                    >
                      Pot on shelf
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        handleExchange(cutting.id, cutting.species)
                      }
                    >
                      Club exchange
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {tab === "journal" && (
        <div style={{ display: "grid", gap: "6px", marginTop: "6px" }}>
          <p style={{ margin: 0, fontSize: "0.78rem", color: "#ffd166" }}>
            Species: {progress.speciesFound}/{progress.speciesTotal} · Rare:{" "}
            {progress.raresFound}/{progress.raresTotal} · Propagated:{" "}
            {progress.propagatedCount} · Show ribbons: {progress.showCount}
          </p>
          {HOUSEPLANT_SPECIES_IDS.map((sid) => {
            const def = HOUSEPLANT_SPECIES[sid];
            const entry = houseplants.journal[sid];
            return (
              <div
                key={sid}
                style={{
                  background: "rgba(18, 28, 22, 0.8)",
                  border: entry?.rareDiscovered
                    ? "1px solid #ffd166"
                    : "1px solid #355240",
                  borderRadius: "6px",
                  padding: "7px 8px",
                  fontSize: "0.78rem",
                }}
              >
                <div style={{ fontWeight: "bold" }}>
                  {def.name}{" "}
                  <span
                    style={{ color: entry?.discovered ? "#74c69d" : "#888" }}
                  >
                    {entry?.discovered ? "· Logged" : "· Undiscovered"}
                  </span>
                </div>
                <div
                  style={{
                    color: entry?.rareDiscovered ? "#ffd166" : "#b8b0c4",
                  }}
                >
                  Rare: {def.rareName}{" "}
                  {entry?.rareDiscovered ? "(Found)" : `(${def.rareCondition})`}
                </div>
                {entry?.propagated && (
                  <div style={{ color: "#95d5b2" }}>Propagated</div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </Panel>
  );
}
