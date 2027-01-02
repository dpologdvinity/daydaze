// Gemstone prospecting: dig at three real sites (two in the Larkspur Forest,
// one on the marina shore), identify the rough stone from its physical clues,
// polish it with the right grit order, then display it, donate its variety to
// the museum or set it into a pendant. Pure and deterministic: the day picks
// which varieties each site's three seams hold (no paid randomness), and a
// seam can be dug once, so recovery cannot be repeated. A specimen's id is its
// seam (`site:day:slot`), so the variety is re-derived on load and a tampered
// save cannot invent one (cleanGemJournal). The journal only grows (mergeGemJournals).
import { hash } from "../city/hash.ts";
import type { RoomId } from "../rooms.ts";
import { isRecord, typedKeys } from "../core/typed.ts";

/** The broad kind of specimen, shown in the journal. */
export type GemKind =
  "crystal" | "gemstone" | "geode" | "mineral" | "meteorite";
/** Surface shine, one of the clues. */
type Luster = "vitreous" | "metallic" | "waxy" | "dull" | "glassy";

/** One variety: its physical clues (hardness on the Mohs scale, luster, streak, magnetism). */
type Variety = {
  name: string;
  kind: GemKind;
  hardness: number;
  luster: Luster;
  streak: string;
  magnetic: boolean;
  /** Whether a polished stone can be set in jewelry. */
  cuts: boolean;
};

/** Every variety by id. Saved ids must never change. */
export const VARIETIES = {
  quartz: {
    name: "Clear quartz",
    kind: "crystal",
    hardness: 7,
    luster: "vitreous",
    streak: "white",
    magnetic: false,
    cuts: false,
  },
  "rose-quartz": {
    name: "Rose quartz",
    kind: "crystal",
    hardness: 7,
    luster: "waxy",
    streak: "white",
    magnetic: false,
    cuts: true,
  },
  garnet: {
    name: "Garnet",
    kind: "gemstone",
    hardness: 7.5,
    luster: "vitreous",
    streak: "white",
    magnetic: false,
    cuts: true,
  },
  tourmaline: {
    name: "Black tourmaline",
    kind: "gemstone",
    hardness: 7,
    luster: "glassy",
    streak: "white",
    magnetic: false,
    cuts: true,
  },
  "amethyst-geode": {
    name: "Amethyst geode",
    kind: "geode",
    hardness: 7,
    luster: "vitreous",
    streak: "white",
    magnetic: false,
    cuts: true,
  },
  "calcite-geode": {
    name: "Calcite geode",
    kind: "geode",
    hardness: 3,
    luster: "vitreous",
    streak: "white",
    magnetic: false,
    cuts: false,
  },
  agate: {
    name: "Banded agate",
    kind: "geode",
    hardness: 6.5,
    luster: "waxy",
    streak: "white",
    magnetic: false,
    cuts: true,
  },
  pyrite: {
    name: "Pyrite",
    kind: "mineral",
    hardness: 6,
    luster: "metallic",
    streak: "black",
    magnetic: false,
    cuts: false,
  },
  obsidian: {
    name: "Obsidian",
    kind: "mineral",
    hardness: 5.5,
    luster: "glassy",
    streak: "white",
    magnetic: false,
    cuts: true,
  },
  "iron-meteorite": {
    name: "Meteorite fragment",
    kind: "meteorite",
    hardness: 4.5,
    luster: "metallic",
    streak: "gray",
    magnetic: true,
    cuts: false,
  },
} as const satisfies Record<string, Variety>;
/** One of VARIETIES' keys. */
export type VarietyId = keyof typeof VARIETIES;

/** A prospecting site: the room it sits in and the varieties its ground can hold. */
type Site = {
  title: string;
  room: RoomId;
  varieties: readonly VarietyId[];
};
/** The three sites. Saved ids must never change. */
export const SITES = {
  "creek-bed": {
    title: "Creek bed gravel",
    room: "forest",
    varieties: ["quartz", "garnet", "agate", "tourmaline", "rose-quartz"],
  },
  "lookout-scree": {
    title: "Lookout scree slope",
    room: "forest",
    varieties: [
      "amethyst-geode",
      "calcite-geode",
      "obsidian",
      "iron-meteorite",
      "tourmaline",
    ],
  },
  "shore-tideline": {
    title: "Marina tideline",
    room: "marina",
    varieties: ["pyrite", "agate", "quartz", "calcite-geode", "iron-meteorite"],
  },
} as const satisfies Record<string, Site>;
/** One of SITES' keys. */
export type SiteId = keyof typeof SITES;
/** The site ids in catalog order. */
export const SITE_IDS = typedKeys(SITES);
/** The variety ids in catalog order. */
export const VARIETY_IDS = typedKeys(VARIETIES);

/** Whether `value` is a site id (a type guard for ids parsed from a seam id). */
const isSite = (value: string): value is SiteId =>
  SITE_IDS.some((id) => id === value);
/** Seams a site shows per day: a cap so prospecting is a short visit, not a grind. */
export const SEAMS_PER_DAY = 3;
/** The strike strength (0..100) that cracks a stone out cleanly; outside chips it. */
export const CLEAN_STRIKE: readonly [number, number] = [40, 70];
/** The specimens a save keeps; the oldest days drop first. */
export const MAX_SPECIMENS = 200;
/** The last day index a save may hold (bounds tampered days). */
const MAX_DAY = 100_000;
/** Hustle XP the first time each variety is polished (paid once per variety by the milestone ledger). */
export const GEM_POLISH_XP = 25;

/** One grit step. */
export type Grit = "coarse" | "medium" | "fine";
/** 0 rough, 1 identified, 2 polished. */
type Stage = 0 | 1 | 2;
/** A dug specimen's progress (its variety comes from its id). */
export type Specimen = { stage: Stage; chipped?: true; set?: true };
/** The player's specimens by seam id. */
export type GemJournal = { specimens: Record<string, Specimen> };

/** The seam's id: `<site>:<day>:<slot>`. */
export const seamId = (site: SiteId, day: number, slot: number): string =>
  `${site}:${day}:${slot}`;

/** The variety inside a seam: the site's list rotated by a hash of the day, so
 * the three seams are always distinct and the mix changes daily. Undefined for
 * a slot the site does not have. */
export function seamVariety(
  site: SiteId,
  day: number,
  slot: number,
): VarietyId | undefined {
  if (!Number.isInteger(slot) || slot < 0 || slot >= SEAMS_PER_DAY)
    return undefined;
  const list = SITES[site].varieties;
  const start = Math.floor(hash(day, SITE_IDS.indexOf(site)) * list.length);
  return list[(start + slot) % list.length];
}

/** The grit order a variety needs: harder stones need more steps. */
export function gritPlan(variety: VarietyId): readonly Grit[] {
  const h = VARIETIES[variety].hardness;
  if (h >= 7) return ["coarse", "medium", "fine"];
  return h >= 5 ? ["medium", "fine"] : ["fine"];
}

/** Handwritten field notes per variety; the survey shows one without naming the stone. */
const NOTES: Record<VarietyId, readonly string[]> = {
  quartz: [
    "Scratches glass and leaves a white streak. Clear as creek water.",
    "Six-sided points, glassy shine, and nothing on the rock scratches it.",
  ],
  "rose-quartz": [
    "Milky pink, waxy to the touch, hard enough to scratch a nail file.",
    "A blush-colored lump with no sparkle, only a soft glow.",
  ],
  garnet: [
    "Deep red grains in the gravel, hard as a steel knife and then some.",
    "Little wine-dark crystals, glassy, and they leave a white streak.",
  ],
  tourmaline: [
    "Black striped rods that shine like glass and will not scratch.",
    "Long, grooved, jet-black crystals with a white streak.",
  ],
  "amethyst-geode": [
    "A heavy, plain rock that rings hollow. Crack it and purple glitters.",
    "Lumpy and dull outside, but it feels hollow when tapped.",
  ],
  "calcite-geode": [
    "A hollow stone lined with soft crystals a coin can scratch.",
    "Pale, hollow inside, and soft enough to mark with a copper penny.",
  ],
  agate: [
    "Waxy stone striped in bands, hard enough to mark a steel blade.",
    "Rounded, cloudy outside and ringed in bands when chipped.",
  ],
  pyrite: [
    "Brassy gold cubes that leave a black streak. Fool's gold.",
    "Shiny like metal, sparks when struck, and it streaks black.",
  ],
  obsidian: [
    "Black volcanic glass with curved, sharp breaks.",
    "Glassy and black, but softer than quartz, and it breaks in shells.",
  ],
  "iron-meteorite": [
    "Heavy, rusty and magnetic, with a gray streak. It fell from the sky.",
    "A dark lump that clings to a magnet and is far too heavy for its size.",
  ],
};

/** The field note the survey shows for a seam (stable for the same day). */
export function surveyNote(
  site: SiteId,
  day: number,
  slot: number,
): string | undefined {
  const variety = seamVariety(site, day, slot);
  if (!variety) return undefined;
  const notes = NOTES[variety];
  return notes[Math.floor(hash(day, slot, 9) * notes.length)];
}

/** A specimen's variety, derived from its seam id (undefined for an id that is not a valid seam). */
export function specimenVariety(id: string): VarietyId | undefined {
  const parts = id.split(":");
  if (parts.length !== 3) return undefined;
  const [site, day, slot] = parts;
  if (!isSite(site) || !/^\d{1,6}$/.test(day) || !/^\d$/.test(slot))
    return undefined;
  const n = Number(day);
  if (n > MAX_DAY) return undefined;
  return seamVariety(site, n, Number(slot));
}

/** Newest-day-first cap. Ids sort by day number, oldest dropped. */
function trim(specimens: Record<string, Specimen>): Record<string, Specimen> {
  const ids = Object.keys(specimens);
  if (ids.length <= MAX_SPECIMENS) return specimens;
  const dayOf = (id: string) => Number(id.split(":")[1]);
  const keep = ids
    .sort((a, b) => dayOf(b) - dayOf(a) || (a < b ? -1 : 1))
    .slice(0, MAX_SPECIMENS);
  return Object.fromEntries(keep.map((id) => [id, specimens[id]]));
}

/** A specimen from untrusted data, or undefined. */
function cleanSpecimen(id: string, raw: unknown): Specimen | undefined {
  const variety = specimenVariety(id);
  if (!variety || !isRecord(raw)) return undefined;
  const stage = raw.stage;
  if (stage !== 0 && stage !== 1 && stage !== 2) return undefined;
  return {
    stage,
    ...(raw.chipped === true ? { chipped: true as const } : {}),
    // Only a polished, cuttable stone can be set in a pendant.
    ...(raw.set === true && stage === 2 && VARIETIES[variety].cuts
      ? { set: true as const }
      : {}),
  };
}

/** `{ gems }` for a save spread when the stored journal holds anything, else `{}`. */
export function gemsField(value: unknown): { gems?: GemJournal } {
  const gems = cleanGemJournal(value);
  return gems ? { gems } : {};
}

/** The journal read from a save: valid seams only, capped; undefined when there is nothing. */
export function cleanGemJournal(value: unknown): GemJournal | undefined {
  if (!isRecord(value) || !isRecord(value.specimens)) return undefined;
  const specimens: Record<string, Specimen> = {};
  for (const [id, raw] of Object.entries(value.specimens)) {
    const clean = cleanSpecimen(id, raw);
    if (clean) specimens[id] = clean;
  }
  return Object.keys(specimens).length
    ? { specimens: trim(specimens) }
    : undefined;
}

/**
 * Digs a seam with a strike strength (0..100). A strike inside CLEAN_STRIKE
 * frees the stone cleanly; any other finite strike chips it (still recovered,
 * but not "clean"). Each seam yields once: a repeat, unknown site, bad slot or
 * a non-finite strike returns `journal` itself.
 */
export function extract(
  journal: GemJournal | undefined,
  site: SiteId,
  day: number,
  slot: number,
  strike: number,
): GemJournal | undefined {
  const variety = seamVariety(site, day, slot);
  if (
    !variety ||
    !Number.isInteger(day) ||
    day < 0 ||
    day > MAX_DAY ||
    !Number.isFinite(strike)
  )
    return journal;
  const id = seamId(site, day, slot);
  if (journal?.specimens[id]) return journal;
  const clean = strike >= CLEAN_STRIKE[0] && strike <= CLEAN_STRIKE[1];
  return {
    specimens: trim({
      ...journal?.specimens,
      [id]: { stage: 0, ...(clean ? {} : { chipped: true as const }) },
    }),
  };
}

/** Identifies a rough stone by the player's guess: only the right variety moves it on (else `journal` itself, so a wrong guess costs nothing). */
export function identify(
  journal: GemJournal | undefined,
  id: string,
  guess: VarietyId,
): GemJournal | undefined {
  const specimen = journal?.specimens[id];
  if (!journal || specimen?.stage !== 0 || specimenVariety(id) !== guess)
    return journal;
  return {
    specimens: { ...journal.specimens, [id]: { ...specimen, stage: 1 } },
  };
}

/** Polishes an identified stone: the grit steps must match its plan exactly. */
export function polish(
  journal: GemJournal | undefined,
  id: string,
  grits: readonly Grit[],
): GemJournal | undefined {
  const specimen = journal?.specimens[id];
  const variety = specimenVariety(id);
  if (!journal || !variety || specimen?.stage !== 1) return journal;
  const plan = gritPlan(variety);
  if (plan.length !== grits.length || plan.some((g, i) => g !== grits[i]))
    return journal;
  return {
    specimens: { ...journal.specimens, [id]: { ...specimen, stage: 2 } },
  };
}

/** Sets a polished, cuttable stone in a pendant (crafting use); once per stone. */
export function setInPendant(
  journal: GemJournal | undefined,
  id: string,
): GemJournal | undefined {
  const specimen = journal?.specimens[id];
  const variety = specimenVariety(id);
  if (
    !journal ||
    !variety ||
    specimen?.stage !== 2 ||
    specimen.set ||
    !VARIETIES[variety].cuts
  )
    return journal;
  return {
    specimens: { ...journal.specimens, [id]: { ...specimen, set: true } },
  };
}

/** The variety ids with at least one polished specimen: what the museum may take and the milestones read. */
export function polishedVarieties(
  journal: GemJournal | undefined,
): VarietyId[] {
  const found = new Set<VarietyId>();
  for (const [id, specimen] of Object.entries(journal?.specimens ?? {})) {
    const variety = specimenVariety(id);
    if (variety && specimen.stage === 2) found.add(variety);
  }
  return [...found];
}

/** The pendants made so far, as variety ids (one per set stone). */
export function pendants(journal: GemJournal | undefined): VarietyId[] {
  return Object.entries(journal?.specimens ?? {}).flatMap(([id, s]) => {
    const variety = specimenVariety(id);
    return variety && s.set ? [variety] : [];
  });
}

/**
 * Two snapshots of one player's journal combine without loss or double
 * counting: union of seams, furthest stage, a stone stays set. `incoming` is
 * re-cleaned. Returns `base` itself when nothing changes.
 */
export function mergeGemJournals(
  base: GemJournal | undefined,
  incoming: GemJournal | undefined,
): GemJournal | undefined {
  const other = cleanGemJournal(incoming);
  if (!other) return base;
  if (!base) return other;
  const specimens = { ...base.specimens };
  let changed = false;
  for (const [id, theirs] of Object.entries(other.specimens)) {
    const mine = specimens[id];
    const next: Specimen = mine
      ? {
          stage: theirs.stage > mine.stage ? theirs.stage : mine.stage,
          ...(mine.chipped ? { chipped: true as const } : {}),
          ...(mine.set || theirs.set ? { set: true as const } : {}),
        }
      : theirs;
    if (!mine || next.stage !== mine.stage || next.set !== mine.set) {
      specimens[id] = next;
      changed = true;
    }
  }
  return changed ? { specimens: trim(specimens) } : base;
}
