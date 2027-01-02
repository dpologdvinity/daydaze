// Thrift Temple's rotating salvage catalog and preparation journal. The actual
// finishing recipes are settled through the existing crafting receipts; this
// free acquisition/preparation journal alone never grants materials or XP.
import { isRecord, typedKeys } from "../core/typed.ts";

export const ANTIQUES = {
  box: {
    name: "Marquetry writing box",
    origin: "Gallery Row stationer's workshop, circa 1920",
    condition: "Lifted veneer and dull wax; the geometric inlay is intact.",
    question: "Which treatment preserves the original inlay?",
    choices: [
      "Reattach the veneer and wax lightly",
      "Sand through to bare wood",
    ],
    correct: 0,
    explanation:
      "The inlay is thin and original. Reattach the loose edges and preserve the surface.",
    commission: "Stationery collector · conserve the original inlay",
    requested: "conserve",
  },
  lamp: {
    name: "Brass reading lamp",
    origin: "Uptown library reading room, circa 1935",
    condition: "Tarnished brass, stable joints and a worn fabric shade.",
    question: "What does the dark surface tell you?",
    choices: ["The metal is beyond repair", "The brass has a surface patina"],
    correct: 1,
    explanation:
      "The stable patina shows age, not loss of structure. Clean gently before choosing a polish.",
    commission: "Library exhibit · polished brass display finish",
    requested: "refinish",
  },
  vase: {
    name: "Blue-glaze porcelain vase",
    origin: "Riverside ceramic studio, circa 1950",
    condition: "A chipped rim and old glaze; the body is stable.",
    question: "How should the chipped rim be treated?",
    choices: [
      "Stabilize the chip and retain the glaze",
      "Scrape off the existing glaze",
    ],
    correct: 0,
    explanation:
      "The old glaze is provenance. Stabilize the rim without removing the decoration.",
    commission: "Ceramics collection · original blue-glaze preservation",
    requested: "conserve",
  },
} as const;
export type AntiqueId = keyof typeof ANTIQUES;
export const ANTIQUE_IDS = typedKeys(ANTIQUES);
export type AntiqueFinish = "conserve" | "refinish";
export const ANTIQUE_FINISHES = ["conserve", "refinish"] as const;
export type AntiqueRecipeId = `antique-${AntiqueId}-${AntiqueFinish}`;

export type AntiqueStage = "appraised" | "acquired" | "cleaned" | "prepared";
export type AntiqueJournal = {
  stages: Partial<Record<AntiqueId, AntiqueStage>>;
  commissions: AntiqueId[];
  display?: AntiqueRecipeId;
  displayAt?: number;
};
const STAGES = ["appraised", "acquired", "cleaned", "prepared"] as const;
const empty = (): AntiqueJournal => ({ stages: {}, commissions: [] });
export const antiqueRecipeFor = (
  id: AntiqueId,
  finish: AntiqueFinish,
): AntiqueRecipeId => `antique-${id}-${finish}`;

/** Rotation is public, deterministic and recurring every three UTC market days. */
export function antiqueStock(day: number): AntiqueId[] {
  if (!Number.isSafeInteger(day) || day < 0) return [];
  return ANTIQUE_IDS.filter((_, index) => index !== day % ANTIQUE_IDS.length);
}

/** Known restoration craft identifiers, separated from regular workshop items. */
export function antiqueRecipe(
  value: unknown,
): { id: AntiqueId; finish: AntiqueFinish } | null {
  for (const id of ANTIQUE_IDS)
    for (const finish of ANTIQUE_FINISHES)
      if (value === antiqueRecipeFor(id, finish)) return { id, finish };
  return null;
}
export const isAntiqueRecipe = (value: unknown): value is AntiqueRecipeId =>
  antiqueRecipe(value) !== null;

/** Inspect the visible condition and answer the treatment question. Wrong
 * answers explain the material without spending money or losing the offer. */
export function appraiseAntique(
  journal: AntiqueJournal | undefined,
  id: AntiqueId,
  answer: number,
  day: number,
) {
  const definition = ANTIQUES[id];
  if (!antiqueStock(day).includes(id))
    return {
      journal,
      feedback: "This find will return on another market day.",
    };
  if (answer !== definition.correct)
    return {
      journal,
      feedback: `Review the condition. ${definition.explanation}`,
    };
  const previous = journal?.stages[id];
  return {
    journal: previous
      ? journal
      : {
          ...(journal ?? empty()),
          stages: { ...journal?.stages, [id]: "appraised" as const },
        },
    feedback: `Correct. ${definition.explanation}`,
  };
}

/** Acquire free salvage while in stock, then clean and prepare in order at
 * the player's workbench. The paid-in-materials finish is a separate receipt. */
export function advanceAntique(
  journal: AntiqueJournal | undefined,
  id: AntiqueId,
  action: "acquire" | "clean" | "prepare",
  day: number,
): AntiqueJournal | undefined {
  const stage = journal?.stages[id];
  if (!journal || !stage) return journal;
  const next =
    action === "acquire" &&
    stage === "appraised" &&
    antiqueStock(day).includes(id)
      ? "acquired"
      : action === "clean" && stage === "acquired"
        ? "cleaned"
        : action === "prepare" && stage === "cleaned"
          ? "prepared"
          : null;
  return next
    ? { ...journal, stages: { ...journal.stages, [id]: next } }
    : journal;
}

/** Save boundary: only recognized projects, preparation stages and display
 * recipe ids. A commission claim still requires accepted craft ownership. */
export function cleanAntiqueJournal(
  value: unknown,
): AntiqueJournal | undefined {
  if (!isRecord(value)) return undefined;
  const journal = empty();
  const stages = isRecord(value.stages) ? value.stages : {};
  for (const id of ANTIQUE_IDS) {
    const stage = STAGES.find((stage) => stage === stages[id]);
    if (stage) journal.stages[id] = stage;
  }
  const commissions: unknown[] = Array.isArray(value.commissions)
    ? value.commissions
    : [];
  journal.commissions = ANTIQUE_IDS.filter((id) => commissions.includes(id));
  if (isAntiqueRecipe(value.display)) {
    journal.display = value.display;
    if (
      typeof value.displayAt === "number" &&
      Number.isSafeInteger(value.displayAt) &&
      value.displayAt > 0 &&
      value.displayAt <= 8_640_000_000_000_000
    )
      journal.displayAt = value.displayAt;
  }
  return journal;
}

/** Keep the furthest preparation and one-time requests across profiles of the
 * same owner. Display selection follows the latest timestamp, with base winning ties. */
export function mergeAntiqueJournals(
  base?: AntiqueJournal,
  incoming?: AntiqueJournal,
): AntiqueJournal | undefined {
  if (!base || !incoming) return base ?? incoming;
  let stages = base.stages;
  for (const id of ANTIQUE_IDS) {
    const stage = incoming.stages[id];
    const old = base.stages[id];
    if (stage && (!old || STAGES.indexOf(stage) > STAGES.indexOf(old)))
      stages = { ...stages, [id]: stage };
  }
  const extra = incoming.commissions.filter(
    (id) => !base.commissions.includes(id),
  );
  const selected =
    incoming.display &&
    (!base.display || (incoming.displayAt ?? 0) > (base.displayAt ?? 0))
      ? incoming
      : base;
  if (stages === base.stages && !extra.length && selected === base) return base;
  return {
    stages,
    commissions: [...base.commissions, ...extra],
    ...(selected.display ? { display: selected.display } : {}),
    ...(selected.displayAt !== undefined
      ? { displayAt: selected.displayAt }
      : {}),
  };
}
