// Rare houseplants, propagation cuttings, fair recovery growth (no death or
// lost progress while away), botanical journal, pot/light choices, and optional
// plant club show & duplicate-cutting exchange hooks.
// Pure, immutable state machine used by the apartment indoor greenhouse display
// and panel (`src/client/rooms/home/houseplants/`). Saved optionally on SaveV1
// as `houseplants`; `cleanHouseplants` validates everything from storage.

import { isRecord, typedKeys } from "../core/typed.ts";

/** Distinctive collectible houseplant species (13+-safe). */
export type HouseplantSpeciesId =
  | "monstera"
  | "philodendron"
  | "pothos"
  | "calathea"
  | "fiddle-leaf"
  | "string-of-pearls";

/** Pot material and color options shared by the panel and 3D greenhouse stand. */
export type HouseplantPotId = "terracotta" | "ceramic" | "brass" | "glass";

/** Indoor greenhouse light spots inside the apartment. */
export type HouseplantLightId = "bright" | "filtered" | "shade";

/** Definition for one houseplant species and its rare cultivar variant. */
export type HouseplantSpeciesDef = {
  readonly id: HouseplantSpeciesId;
  readonly name: string;
  readonly rareName: string;
  readonly rareCondition: string;
  readonly preferredLight: HouseplantLightId;
  readonly growthDurationMs: number;
  readonly cost: number;
  readonly leafColor: string;
  readonly rareColor: string;
  readonly shape: "broad" | "heart" | "trail" | "round" | "upright" | "pearls";
};

/** Catalog of 6 distinctive houseplant species and rare cultivar variants. */
export const HOUSEPLANT_SPECIES: Record<
  HouseplantSpeciesId,
  HouseplantSpeciesDef
> = {
  monstera: {
    id: "monstera",
    name: "Monstera Deliciosa",
    rareName: "Thai Constellation",
    rareCondition: "Sunny window + 2 or more waterings",
    preferredLight: "bright",
    growthDurationMs: 120_000,
    cost: 0,
    leafColor: "#2d6a4f",
    rareColor: "#d9ed92",
    shape: "broad",
  },
  philodendron: {
    id: "philodendron",
    name: "Velvet Philodendron",
    rareName: "Pink Princess",
    rareCondition: "Propagated cutting in the Sunny window",
    preferredLight: "bright",
    growthDurationMs: 110_000,
    cost: 18,
    leafColor: "#386641",
    rareColor: "#f284a7",
    shape: "heart",
  },
  pothos: {
    id: "pothos",
    name: "Golden Pothos",
    rareName: "N'Joy Marble",
    rareCondition: "Mature growth in the Cozy corner",
    preferredLight: "shade",
    growthDurationMs: 90_000,
    cost: 12,
    leafColor: "#52b788",
    rareColor: "#f1f5e6",
    shape: "trail",
  },
  calathea: {
    id: "calathea",
    name: "Peacock Calathea",
    rareName: "Medallion Rose",
    rareCondition: "Filtered shelf in a ceramic or glass pot",
    preferredLight: "filtered",
    growthDurationMs: 100_000,
    cost: 20,
    leafColor: "#1b4332",
    rareColor: "#e5989b",
    shape: "round",
  },
  "fiddle-leaf": {
    id: "fiddle-leaf",
    name: "Fiddle-Leaf Fig",
    rareName: "Sunburst Variegated",
    rareCondition: "Sunny window in a terracotta or brass pot",
    preferredLight: "bright",
    growthDurationMs: 150_000,
    cost: 26,
    leafColor: "#3a5a40",
    rareColor: "#ffd166",
    shape: "upright",
  },
  "string-of-pearls": {
    id: "string-of-pearls",
    name: "String of Pearls",
    rareName: "Variegated Tears",
    rareCondition: "Propagated cutting reaching stage 3+",
    preferredLight: "bright",
    growthDurationMs: 105_000,
    cost: 22,
    leafColor: "#40916c",
    rareColor: "#cfe8a9",
    shape: "pearls",
  },
};

export const HOUSEPLANT_SPECIES_IDS = typedKeys(HOUSEPLANT_SPECIES);

/** Pot styles available for indoor houseplants. */
export const HOUSEPLANT_POTS: Record<
  HouseplantPotId,
  { readonly label: string; readonly color: string; readonly rim: string }
> = {
  terracotta: { label: "Terracotta", color: "#c86d51", rim: "#a9553c" },
  ceramic: { label: "Glazed ceramic", color: "#e8dfd3", rim: "#c9bfb0" },
  brass: { label: "Brushed brass", color: "#c9a45c", rim: "#9d7b38" },
  glass: { label: "Fluted glass", color: "#8ec5bc", rim: "#639c93" },
};

export const HOUSEPLANT_POT_IDS = typedKeys(HOUSEPLANT_POTS);

/** Light spots on the indoor greenhouse stand. */
export const HOUSEPLANT_LIGHTS: Record<
  HouseplantLightId,
  { readonly label: string; readonly hint: string }
> = {
  bright: { label: "Sunny window", hint: "High light" },
  filtered: { label: "Filtered shelf", hint: "Soft indirect light" },
  shade: { label: "Cozy corner", hint: "Low light" },
};

export const HOUSEPLANT_LIGHT_IDS = typedKeys(HOUSEPLANT_LIGHTS);

/** Soil stays moist for 12 hours after watering; after that growth pauses. */
export const PLANT_MOIST_MS = 12 * 60 * 60 * 1000;
/** Maximum potted plants displayed on the apartment indoor greenhouse stand. */
export const MAX_SHELF_PLANTS = 6;
/** Maximum cuttings held in the propagation tray. */
export const MAX_CUTTINGS = 12;
/** Maximum propagation receipt IDs kept for duplicate protection. */
export const MAX_RECEIPTS = 48;
/** A six-generation propagation lineage fits within these bounded IDs. */
const MAX_PLANT_ID = 128;
const MAX_CUTTING_ID = 144;

/** One potted plant on the indoor greenhouse shelf. */
export type HouseplantInstance = {
  id: string;
  species: HouseplantSpeciesId;
  pot: HouseplantPotId;
  light: HouseplantLightId;
  plantedAt: number;
  wateredAt: number;
  growthMs: number;
  waterings: number;
  rare: boolean;
  propagated?: true;
};

/** One unpotted cutting in the propagation tray. */
export type HouseplantCutting = {
  id: string;
  species: HouseplantSpeciesId;
  pot: HouseplantPotId;
  light: HouseplantLightId;
  parentRare: boolean;
  createdAt: number;
};

/** Botanical journal entry for a single species. */
export type BotanicalEntry = {
  discovered: true;
  rareDiscovered?: true;
  propagated?: true;
  timesGrown: number;
};

/** Entry recorded in the optional plant club show showcase. */
export type PlantShowEntry = {
  plantId: string;
  species: HouseplantSpeciesId;
  rare: boolean;
  pot: HouseplantPotId;
  score: number;
  enteredAt: number;
};

/** Persisted indoor houseplant collection. */
export type HouseplantSave = {
  /** Monotonic local operation count, used to reject older inventory snapshots. */
  revision?: number;
  plants: HouseplantInstance[];
  cuttings: HouseplantCutting[];
  journal: Partial<Record<HouseplantSpeciesId, BotanicalEntry>>;
  propagationReceipts: string[];
  showEntries: PlantShowEntry[];
};

/** Computed growth snapshot for a potted houseplant. */
export type HouseplantGrowth = {
  stage: 0 | 1 | 2 | 3 | 4;
  progress: number;
  mature: boolean;
  dry: boolean;
};

/** Type guard for species IDs (own keys only). */
export function isHouseplantSpeciesId(
  value: unknown,
): value is HouseplantSpeciesId {
  return typeof value === "string" && Object.hasOwn(HOUSEPLANT_SPECIES, value);
}

/** Type guard for pot IDs (own keys only). */
export function isHouseplantPotId(value: unknown): value is HouseplantPotId {
  return typeof value === "string" && Object.hasOwn(HOUSEPLANT_POTS, value);
}

/** Type guard for light IDs (own keys only). */
export function isHouseplantLightId(
  value: unknown,
): value is HouseplantLightId {
  return typeof value === "string" && Object.hasOwn(HOUSEPLANT_LIGHTS, value);
}

function positiveTime(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) && value > 0
    ? value
    : null;
}

/** Starter houseplant collection: one Monstera Deliciosa on the sunny window. */
export function createDefaultHouseplants(
  now: number = Date.now(),
): HouseplantSave {
  const start = now > 0 ? now : 1;
  return {
    plants: [
      {
        id: "starter-monstera",
        species: "monstera",
        pot: "terracotta",
        light: "bright",
        plantedAt: start,
        wateredAt: start,
        growthMs: 0,
        waterings: 1,
        rare: false,
      },
    ],
    cuttings: [],
    journal: {
      monstera: { discovered: true, timesGrown: 1 },
    },
    propagationReceipts: [],
    showEntries: [],
  };
}

/**
 * Validates and salvages a HouseplantSave from untrusted storage/network JSON.
 * Deduplicates plant IDs, cutting IDs, receipts, and show entries, and bounds
 * every array length.
 */
export function cleanHouseplants(raw: unknown): HouseplantSave {
  if (!isRecord(raw)) return createDefaultHouseplants();

  const plants: HouseplantInstance[] = [];
  const seenPlantIds = new Set<string>();
  if (Array.isArray(raw.plants)) {
    for (const entry of raw.plants) {
      if (plants.length >= MAX_SHELF_PLANTS) break;
      if (!isRecord(entry)) continue;
      if (
        typeof entry.id !== "string" ||
        entry.id.length === 0 ||
        entry.id.length > MAX_PLANT_ID ||
        seenPlantIds.has(entry.id)
      )
        continue;
      if (
        !isHouseplantSpeciesId(entry.species) ||
        !isHouseplantPotId(entry.pot) ||
        !isHouseplantLightId(entry.light)
      )
        continue;
      const plantedAt = positiveTime(entry.plantedAt) ?? 1;
      const wateredAt = Math.max(
        plantedAt,
        positiveTime(entry.wateredAt) ?? plantedAt,
      );
      const growthMs =
        typeof entry.growthMs === "number" &&
        Number.isFinite(entry.growthMs) &&
        entry.growthMs > 0
          ? Math.min(
              HOUSEPLANT_SPECIES[entry.species].growthDurationMs,
              entry.growthMs,
            )
          : 0;
      const waterings =
        typeof entry.waterings === "number" &&
        Number.isFinite(entry.waterings) &&
        entry.waterings > 0
          ? Math.min(Number.MAX_SAFE_INTEGER, Math.floor(entry.waterings))
          : 0;
      seenPlantIds.add(entry.id);
      plants.push({
        id: entry.id,
        species: entry.species,
        pot: entry.pot,
        light: entry.light,
        plantedAt,
        wateredAt,
        growthMs,
        waterings,
        rare: entry.rare === true,
        ...(entry.propagated === true ? { propagated: true } : {}),
      });
    }
  }

  const cuttings: HouseplantCutting[] = [];
  const seenCuttingIds = new Set<string>();
  if (Array.isArray(raw.cuttings)) {
    for (const entry of raw.cuttings) {
      if (cuttings.length >= MAX_CUTTINGS) break;
      if (!isRecord(entry)) continue;
      if (
        typeof entry.id !== "string" ||
        entry.id.length === 0 ||
        entry.id.length > MAX_CUTTING_ID ||
        seenCuttingIds.has(entry.id)
      )
        continue;
      if (
        !isHouseplantSpeciesId(entry.species) ||
        !isHouseplantPotId(entry.pot) ||
        !isHouseplantLightId(entry.light)
      )
        continue;
      const createdAt = positiveTime(entry.createdAt) ?? 1;
      seenCuttingIds.add(entry.id);
      cuttings.push({
        id: entry.id,
        species: entry.species,
        pot: entry.pot,
        light: entry.light,
        parentRare: entry.parentRare === true,
        createdAt,
      });
    }
  }

  const journal: Partial<Record<HouseplantSpeciesId, BotanicalEntry>> = {};
  if (isRecord(raw.journal)) {
    for (const id of HOUSEPLANT_SPECIES_IDS) {
      const entry = raw.journal[id];
      if (!isRecord(entry) || entry.discovered !== true) continue;
      const timesGrown =
        typeof entry.timesGrown === "number" &&
        Number.isFinite(entry.timesGrown) &&
        entry.timesGrown >= 1
          ? Math.min(Number.MAX_SAFE_INTEGER, Math.floor(entry.timesGrown))
          : 1;
      journal[id] = {
        discovered: true,
        ...(entry.rareDiscovered === true ? { rareDiscovered: true } : {}),
        ...(entry.propagated === true ? { propagated: true } : {}),
        timesGrown,
      };
    }
  }

  const propagationReceipts: string[] = [];
  const seenReceipts = new Set<string>();
  if (Array.isArray(raw.propagationReceipts)) {
    for (const r of raw.propagationReceipts) {
      if (propagationReceipts.length >= MAX_RECEIPTS) break;
      if (typeof r !== "string" || r.length === 0 || r.length > MAX_CUTTING_ID)
        continue;
      if (seenReceipts.has(r)) continue;
      seenReceipts.add(r);
      propagationReceipts.push(r);
    }
  }

  const showEntries: PlantShowEntry[] = [];
  const seenShowPlants = new Set<string>();
  if (Array.isArray(raw.showEntries)) {
    for (const entry of raw.showEntries) {
      if (showEntries.length >= MAX_SHELF_PLANTS) break;
      if (!isRecord(entry)) continue;
      if (
        typeof entry.plantId !== "string" ||
        entry.plantId.length === 0 ||
        entry.plantId.length > MAX_PLANT_ID ||
        seenShowPlants.has(entry.plantId)
      )
        continue;
      if (
        !isHouseplantSpeciesId(entry.species) ||
        !isHouseplantPotId(entry.pot)
      )
        continue;
      const score =
        typeof entry.score === "number" &&
        Number.isFinite(entry.score) &&
        entry.score > 0
          ? Math.min(100, Math.round(entry.score))
          : 0;
      if (score === 0) continue;
      const enteredAt = positiveTime(entry.enteredAt) ?? 1;
      seenShowPlants.add(entry.plantId);
      showEntries.push({
        plantId: entry.plantId,
        species: entry.species,
        rare: entry.rare === true,
        pot: entry.pot,
        score,
        enteredAt,
      });
    }
  }

  if (
    plants.length === 0 &&
    cuttings.length === 0 &&
    Object.keys(journal).length === 0
  ) {
    return createDefaultHouseplants();
  }

  const revision =
    typeof raw.revision === "number" &&
    Number.isSafeInteger(raw.revision) &&
    raw.revision > 0
      ? raw.revision
      : undefined;
  return {
    plants,
    cuttings,
    journal,
    propagationReceipts,
    showEntries,
    ...(revision ? { revision } : {}),
  };
}

/**
 * Calculates fair recovery growth. Growth advances while soil is moist
 * (up to PLANT_MOIST_MS after watering) and simply pauses when dry.
 * Plants never die or lose progress while the player is away.
 */
export function plantGrowth(
  plant: HouseplantInstance,
  now: number,
): HouseplantGrowth {
  const def = HOUSEPLANT_SPECIES[plant.species];
  const elapsed = Math.max(0, now - plant.wateredAt);
  const dry = elapsed > PLANT_MOIST_MS;
  const accrued = plant.growthMs + Math.min(elapsed, PLANT_MOIST_MS);
  const progress = Math.min(1, Math.max(0, accrued / def.growthDurationMs));
  if (progress >= 1) {
    return { stage: 4, progress: 1, mature: true, dry };
  }
  if (progress >= 0.66) return { stage: 3, progress, mature: false, dry };
  if (progress >= 0.33) return { stage: 2, progress, mature: false, dry };
  if (accrued > 0) return { stage: 1, progress, mature: false, dry };
  return { stage: 0, progress: 0, mature: false, dry };
}

/**
 * Returns true when a potted houseplant satisfies its documented rare cultivar
 * discovery condition.
 */
export function evaluateRareVariant(
  plant: HouseplantInstance,
  stage: HouseplantGrowth["stage"],
): boolean {
  if (plant.rare) return true;
  switch (plant.species) {
    case "monstera":
      return plant.light === "bright" && plant.waterings >= 2 && stage >= 2;
    case "philodendron":
      return plant.propagated === true && plant.light === "bright";
    case "pothos":
      return plant.light === "shade" && stage >= 4;
    case "calathea":
      return (
        plant.light === "filtered" &&
        (plant.pot === "ceramic" || plant.pot === "glass") &&
        stage >= 2
      );
    case "fiddle-leaf":
      return (
        plant.light === "bright" &&
        (plant.pot === "terracotta" || plant.pot === "brass") &&
        stage >= 2
      );
    case "string-of-pearls":
      return plant.propagated === true && stage >= 3;
  }
}

function recordJournal(
  journal: HouseplantSave["journal"],
  species: HouseplantSpeciesId,
  patch: Partial<BotanicalEntry>,
): HouseplantSave["journal"] {
  const prev = journal[species];
  const next: BotanicalEntry = {
    discovered: true,
    timesGrown: prev ? prev.timesGrown : 1,
    ...(prev?.rareDiscovered || patch.rareDiscovered
      ? { rareDiscovered: true }
      : {}),
    ...(prev?.propagated || patch.propagated ? { propagated: true } : {}),
  };
  if (patch.timesGrown !== undefined) {
    next.timesGrown = Math.max(next.timesGrown, patch.timesGrown);
  }
  return { ...journal, [species]: next };
}

/** Increment the operation count for every successful local change. */
function changed(
  state: HouseplantSave,
  patch: Partial<HouseplantSave>,
): HouseplantSave {
  return {
    ...state,
    ...patch,
    revision: Math.min(Number.MAX_SAFE_INTEGER, (state.revision ?? 0) + 1),
  };
}

/** Waters a plant, banking accrued growth, resetting moisture, and checking rare conditions. */
export function waterPlant(
  state: HouseplantSave,
  plantId: string,
  now: number,
): HouseplantSave | null {
  const idx = state.plants.findIndex((p) => p.id === plantId);
  if (idx < 0) return null;
  const plant = state.plants[idx];
  const elapsed = Math.max(0, now - plant.wateredAt);
  const def = HOUSEPLANT_SPECIES[plant.species];
  const growthMs = Math.min(
    def.growthDurationMs,
    plant.growthMs + Math.min(elapsed, PLANT_MOIST_MS),
  );
  const nextPlant: HouseplantInstance = {
    ...plant,
    wateredAt: Math.max(plant.wateredAt, now),
    growthMs,
    waterings: Math.min(Number.MAX_SAFE_INTEGER, plant.waterings + 1),
  };
  const g = plantGrowth(nextPlant, now);
  const isRare = evaluateRareVariant(nextPlant, g.stage);
  if (isRare) nextPlant.rare = true;

  const plants = state.plants.map((p, i) => (i === idx ? nextPlant : p));
  const journal = isRare
    ? recordJournal(state.journal, nextPlant.species, { rareDiscovered: true })
    : state.journal;

  return changed(state, { plants, journal });
}

/** Changes a potted plant's pot choice (non-destructive). */
export function changePlantPot(
  state: HouseplantSave,
  plantId: string,
  pot: HouseplantPotId,
): HouseplantSave | null {
  const idx = state.plants.findIndex((p) => p.id === plantId);
  if (idx < 0) return null;
  const plants = state.plants.map((p, i) => (i === idx ? { ...p, pot } : p));
  return changed(state, { plants });
}

/** Moves a potted plant to a different indoor light spot. */
export function changePlantLight(
  state: HouseplantSave,
  plantId: string,
  light: HouseplantLightId,
): HouseplantSave | null {
  const idx = state.plants.findIndex((p) => p.id === plantId);
  if (idx < 0) return null;
  const plants = state.plants.map((p, i) => (i === idx ? { ...p, light } : p));
  return changed(state, { plants });
}

/** True when a plant is mature enough (stage 2+) to yield a propagation cutting. */
export function canPropagate(plant: HouseplantInstance, now: number): boolean {
  return plantGrowth(plant, now).stage >= 2;
}

/**
 * Takes a propagation cutting from a healthy plant (stage 2+). Duplicate
 * cuttings for the same plant and growth stage are rejected by receipt ID.
 */
export function takeCutting(
  state: HouseplantSave,
  plantId: string,
  now: number,
): { state: HouseplantSave; cuttingId: string } | null {
  if (state.cuttings.length >= MAX_CUTTINGS) return null;
  const plant = state.plants.find((p) => p.id === plantId);
  if (!plant) return null;
  const g = plantGrowth(plant, now);
  if (g.stage < 2) return null;

  const receipt = `${plant.id}:s${g.stage}`;
  if (state.propagationReceipts.includes(receipt)) return null;

  const cuttingId = `cut-${plant.id}-s${g.stage}`;
  const cutting: HouseplantCutting = {
    id: cuttingId,
    species: plant.species,
    pot: plant.pot,
    light: plant.light,
    parentRare: plant.rare,
    createdAt: now,
  };
  const nextReceipts = [...state.propagationReceipts, receipt].slice(
    -MAX_RECEIPTS,
  );
  return {
    cuttingId,
    state: changed(state, {
      cuttings: [...state.cuttings, cutting],
      propagationReceipts: nextReceipts,
      journal: recordJournal(state.journal, plant.species, {
        propagated: true,
      }),
    }),
  };
}

/** Pots a cutting into an open shelf slot with the chosen pot and light spot. */
export function potCutting(
  state: HouseplantSave,
  cuttingId: string,
  pot: HouseplantPotId,
  light: HouseplantLightId,
  now: number,
): HouseplantSave | null {
  if (state.plants.length >= MAX_SHELF_PLANTS) return null;
  const cutting = state.cuttings.find((c) => c.id === cuttingId);
  if (!cutting) return null;
  const inheritedId = `prop-${cutting.id}`;
  const newId =
    inheritedId.length <= MAX_PLANT_ID
      ? inheritedId
      : `prop-${cutting.species}-${cutting.createdAt}-${state.plants.length}`;
  if (state.plants.some((p) => p.id === newId)) return null;

  const plant: HouseplantInstance = {
    id: newId,
    species: cutting.species,
    pot,
    light,
    plantedAt: now,
    wateredAt: now,
    growthMs: 0,
    waterings: 1,
    rare: false,
    propagated: true,
  };
  const prevTimes = state.journal[cutting.species]?.timesGrown ?? 0;
  const rare = evaluateRareVariant(plant, 0);
  if (rare) plant.rare = true;

  return changed(state, {
    plants: [...state.plants, plant],
    cuttings: state.cuttings.filter((c) => c.id !== cuttingId),
    journal: recordJournal(state.journal, cutting.species, {
      timesGrown: prevTimes + 1,
      ...(rare ? { rareDiscovered: true } : {}),
    }),
  });
}

/**
 * Optional plant club cutting exchange: swaps one spare cutting for a starter
 * cutting of a different species.
 */
export function exchangeCutting(
  state: HouseplantSave,
  cuttingId: string,
  targetSpecies: HouseplantSpeciesId,
  now: number,
): HouseplantSave | null {
  const idx = state.cuttings.findIndex((c) => c.id === cuttingId);
  if (idx < 0) return null;
  const current = state.cuttings[idx];
  if (current.species === targetSpecies) return null;

  const swapped: HouseplantCutting = {
    id: `ex-${targetSpecies}-${now}-${idx}`,
    species: targetSpecies,
    pot: current.pot,
    light: HOUSEPLANT_SPECIES[targetSpecies].preferredLight,
    parentRare: false,
    createdAt: now,
  };
  const cuttings = state.cuttings.map((c, i) => (i === idx ? swapped : c));
  return changed(state, { cuttings });
}

/** Adds a new starter plant to an open greenhouse shelf slot. */
export function acquirePlant(
  state: HouseplantSave,
  species: HouseplantSpeciesId,
  pot: HouseplantPotId,
  light: HouseplantLightId,
  now: number,
): { state: HouseplantSave; plantId: string; cost: number } | null {
  if (state.plants.length >= MAX_SHELF_PLANTS) return null;
  const def = HOUSEPLANT_SPECIES[species];
  const plantId = `${species}-${now}-${state.plants.length}`;
  const plant: HouseplantInstance = {
    id: plantId,
    species,
    pot,
    light,
    plantedAt: now,
    wateredAt: now,
    growthMs: 0,
    waterings: 1,
    rare: false,
  };
  const prevTimes = state.journal[species]?.timesGrown ?? 0;
  return {
    plantId,
    cost: def.cost,
    state: changed(state, {
      plants: [...state.plants, plant],
      journal: recordJournal(state.journal, species, {
        timesGrown: prevTimes + 1,
      }),
    }),
  };
}

/**
 * Enters a mature plant (stage 4) into the optional plant club show showcase.
 * Idempotent per plant ID.
 */
export function submitPlantShowEntry(
  state: HouseplantSave,
  plantId: string,
  now: number,
): { state: HouseplantSave; entry: PlantShowEntry } | null {
  const plant = state.plants.find((p) => p.id === plantId);
  if (!plant) return null;
  if (
    state.showEntries.length >= MAX_SHELF_PLANTS ||
    state.showEntries.some((e) => e.plantId === plantId)
  )
    return null;
  const g = plantGrowth(plant, now);
  if (!g.mature) return null;

  const def = HOUSEPLANT_SPECIES[plant.species];
  let score = 60;
  if (plant.light === def.preferredLight) score += 15;
  if (plant.rare) score += 20;
  if (plant.propagated) score += 5;

  const entry: PlantShowEntry = {
    plantId,
    species: plant.species,
    rare: plant.rare,
    pot: plant.pot,
    score: Math.min(100, score),
    enteredAt: now,
  };
  return {
    entry,
    state: changed(state, {
      showEntries: [...state.showEntries, entry].slice(0, MAX_SHELF_PLANTS),
    }),
  };
}

/** Summary counts for the botanical journal HUD. */
export function journalProgress(state: HouseplantSave) {
  let speciesFound = 0;
  let raresFound = 0;
  let propagatedCount = 0;
  for (const id of HOUSEPLANT_SPECIES_IDS) {
    const entry = state.journal[id];
    if (!entry) continue;
    if (entry.discovered) speciesFound++;
    if (entry.rareDiscovered) raresFound++;
    if (entry.propagated) propagatedCount++;
  }
  return {
    speciesFound,
    speciesTotal: HOUSEPLANT_SPECIES_IDS.length,
    raresFound,
    raresTotal: HOUSEPLANT_SPECIES_IDS.length,
    propagatedCount,
    showCount: state.showEntries.length,
  };
}

/**
 * Pure XP milestones derived strictly from the botanical journal and show
 * entries so reloads and duplicate actions never double-pay.
 */
export function houseplantMilestones(
  state: HouseplantSave,
): { id: string; xp: number; ladder: "hustle" }[] {
  const out: { id: string; xp: number; ladder: "hustle" }[] = [];
  for (const id of HOUSEPLANT_SPECIES_IDS) {
    const entry = state.journal[id];
    if (!entry) continue;
    if (entry.discovered) {
      out.push({ id: `houseplant:species:${id}`, xp: 15, ladder: "hustle" });
    }
    if (entry.rareDiscovered) {
      out.push({ id: `houseplant:rare:${id}`, xp: 30, ladder: "hustle" });
    }
    if (entry.propagated) {
      out.push({ id: `houseplant:prop:${id}`, xp: 10, ladder: "hustle" });
    }
  }
  if (state.showEntries.length > 0) {
    out.push({ id: "houseplant:show:first", xp: 20, ladder: "hustle" });
  }
  return out;
}
