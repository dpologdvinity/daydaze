// The thrift restoration steps, their provenance, and their one-time placeable
// reward. The player buys a worn antique at the Thrift Temple, cleans it, sands
// it and picks a finish; finishing adds the matching furniture piece
// (home/decor.ts) to the stash exactly once. Two projects exist (a table and a
// cabinet), each saved under its own key. Pure; every field from a save goes
// through cleanRestoration, so provenance text and dates are validated.
import { spend } from "../economy/wallet.ts";
import type { Stash } from "../home/stash.ts";

/** Coins for the worn antique table. */
export const ANTIQUE_PRICE = 25;
/** Where a bought piece says it came from. */
export const DEFAULT_RESTORATION_SOURCE = "Thrift Temple";
/** Longest provenance source text kept after trimming. */
export const MAX_PROVENANCE_SOURCE_LEN = 64;
/** Largest epoch ms a JavaScript Date can hold; later timestamps are rejected. */
const MAX_DATE_MS = 8_640_000_000_000_000;
/** The furniture ids a finished table becomes: [natural, walnut]. */
export const RESTORED_TABLES = [
  "restored-natural-table",
  "restored-walnut-table",
] as const;

/** The furniture ids a finished cabinet becomes: [natural, walnut]. */
export const RESTORED_CABINETS = [
  "restored-natural-cabinet",
  "restored-walnut-cabinet",
] as const;

/**
 * The restorable pieces: `key` is the save field holding its progress, `price`
 * the coins to buy it, `finishes` the pieces [natural, walnut] it can become.
 */
export const RESTORATION_PROJECTS = {
  table: {
    key: "restoration",
    label: "Drum bookcase table",
    noun: "table",
    price: ANTIQUE_PRICE,
    finishes: RESTORED_TABLES,
  },
  cabinet: {
    key: "cabinetRestoration",
    label: "Vintage cabinet",
    noun: "cabinet",
    price: 35,
    finishes: RESTORED_CABINETS,
  },
} as const;
/** "table" or "cabinet". */
export type RestorationProjectId = keyof typeof RESTORATION_PROJECTS;
/** The project ids in a fixed order, for iterating. */
export const RESTORATION_IDS = ["table", "cabinet"] as const;

/** The save fields that hold each project's progress (absent until bought). */
export type RestorationProjects = {
  restoration?: Restoration;
  cabinetRestoration?: Restoration;
};

/** The two finishes a sanded piece can take. */
export type RestorationFinish = "natural" | "walnut";
export type RestorationStage = "worn" | "cleaned" | "sanded" | "finished";

/** Where and when a piece was acquired and finished; every field is optional. */
export type RestorationProvenance = {
  /** Where the piece was acquired (for example, "Thrift Temple"). */
  source?: string;
  /** Epoch milliseconds when the piece was bought. */
  acquiredAt?: number;
  /** Epoch milliseconds when the restoration was finished. */
  finishedAt?: number;
};

/**
 * One project's progress. Only a finished piece has a `finish`, and only a
 * finished one may carry `finishedAt`.
 */
export type Restoration =
  | ({ stage: "worn" | "cleaned" | "sanded" } & RestorationProvenance)
  | ({ stage: "finished"; finish: RestorationFinish } & RestorationProvenance);

/** What the player does next: buy it, clean it, sand it or pick a finish. */
export type RestorationAction = "buy" | "clean" | "sand" | RestorationFinish;

/** English month abbreviations, indexed by `getUTCMonth()`. */
const SHORT_MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;

const STAGE_LABELS: Record<RestorationStage, string> = {
  worn: "Stage 1/4 · Worn",
  cleaned: "Stage 2/4 · Cleaned",
  sanded: "Stage 3/4 · Sanded",
  finished: "Stage 4/4 · Finished",
};

/** Whether the text has an ASCII control character (below space, or DEL). */
function hasControlChars(text: string): boolean {
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    if (code < 0x20 || code === 0x7f) return true;
  }
  return false;
}

/** A field of an untrusted object, or undefined when absent. */
function readField(value: object, key: string): unknown {
  return key in value ? Reflect.get(value, key) : undefined;
}

/** A trimmed provenance source, or undefined if empty, too long or has control characters. */
function cleanSource(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  if (
    trimmed.length === 0 ||
    trimmed.length > MAX_PROVENANCE_SOURCE_LEN ||
    hasControlChars(trimmed)
  ) {
    return undefined;
  }
  return trimmed;
}

/** A valid epoch ms (positive whole number within the Date range), else undefined. */
function cleanTimestamp(value: unknown): number | undefined {
  return typeof value === "number" &&
    Number.isSafeInteger(value) &&
    value > 0 &&
    value <= MAX_DATE_MS
    ? value
    : undefined;
}

/**
 * The valid parts of an untrusted provenance. `finishedAt` is read only when
 * `allowFinishedAt` (a finished piece) and must not precede `acquiredAt`.
 */
function cleanProvenance(
  value: object,
  allowFinishedAt: boolean,
): RestorationProvenance {
  const source = cleanSource(readField(value, "source"));
  const acquiredAt = cleanTimestamp(readField(value, "acquiredAt"));
  const rawFinishedAt = allowFinishedAt
    ? cleanTimestamp(readField(value, "finishedAt"))
    : undefined;
  const finishedAt =
    rawFinishedAt !== undefined &&
    (acquiredAt === undefined || rawFinishedAt >= acquiredAt)
      ? rawFinishedAt
      : undefined;
  return {
    ...(source !== undefined ? { source } : {}),
    ...(acquiredAt !== undefined ? { acquiredAt } : {}),
    ...(finishedAt !== undefined ? { finishedAt } : {}),
  };
}

/** "Mon D, YYYY" in UTC, so every player sees the same date. */
function formatUtcDate(timestamp: number): string {
  const date = new Date(timestamp);
  return `${SHORT_MONTHS[date.getUTCMonth()]} ${date.getUTCDate()}, ${date.getUTCFullYear()}`;
}

/**
 * Formats a restoration project's provenance summary deterministically, e.g.
 * "From Thrift Temple · Acquired Dec 29, 2026" (parts joined by " · "; empty
 * when nothing valid is recorded).
 */
export function formatProvenance(restoration: Restoration): string {
  const { source, acquiredAt, finishedAt } = cleanProvenance(
    restoration,
    restoration.stage === "finished",
  );
  const parts: string[] = [];
  if (source !== undefined) parts.push(`From ${source}`);
  if (acquiredAt !== undefined)
    parts.push(`Acquired ${formatUtcDate(acquiredAt)}`);
  if (finishedAt !== undefined)
    parts.push(`Restored ${formatUtcDate(finishedAt)}`);
  return parts.join(" · ");
}

/** Formats the restoration stage progress label for display. */
export function formatRestorationStage(restoration: Restoration): string {
  return STAGE_LABELS[restoration.stage];
}

/**
 * A restoration from untrusted data, or undefined when its stage (or, for a
 * finished piece, its finish) is not recognized. Provenance is sanitized.
 */
export function cleanRestoration(value: unknown): Restoration | undefined {
  if (typeof value !== "object" || value === null || !("stage" in value))
    return undefined;
  if (
    value.stage === "worn" ||
    value.stage === "cleaned" ||
    value.stage === "sanded"
  ) {
    return { stage: value.stage, ...cleanProvenance(value, false) };
  }
  if (
    value.stage === "finished" &&
    "finish" in value &&
    (value.finish === "natural" || value.finish === "walnut")
  ) {
    return {
      stage: "finished",
      finish: value.finish,
      ...cleanProvenance(value, true),
    };
  }
  return undefined;
}

/**
 * Moves a project one step along: buy (spends the price, starts "worn"), clean
 * (worn to cleaned), sand (cleaned to sanded), or a finish (sanded to finished,
 * adding the matching restored piece to the stash once). Any step out of order
 * (including buying a second time) or an unaffordable purchase returns null.
 * `now` stamps `acquiredAt`/`finishedAt` (dropped if invalid or earlier than
 * the purchase). Returns a new save.
 */
export function restoreFurniture<
  T extends RestorationProjects & { coins: number; stash: Stash },
>(
  save: T,
  action: RestorationAction,
  now = Date.now(),
  project: RestorationProjectId = "table",
): T | null {
  const { key, price, finishes } = RESTORATION_PROJECTS[project];
  const current = save[key];
  const stage = current?.stage;
  if (action === "buy" && !stage) {
    const coins = spend(save.coins, price);
    if (coins === null) return null;
    const acquiredAt = cleanTimestamp(now);
    return {
      ...save,
      coins,
      [key]: {
        stage: "worn",
        source: DEFAULT_RESTORATION_SOURCE,
        ...(acquiredAt !== undefined ? { acquiredAt } : {}),
      },
    };
  }
  if (current && action === "clean" && stage === "worn") {
    return {
      ...save,
      [key]: { stage: "cleaned", ...cleanProvenance(current, false) },
    };
  }
  if (current && action === "sand" && stage === "cleaned") {
    return {
      ...save,
      [key]: { stage: "sanded", ...cleanProvenance(current, false) },
    };
  }
  if (
    current &&
    (action === "natural" || action === "walnut") &&
    stage === "sanded"
  ) {
    const id = finishes[action === "natural" ? 0 : 1];
    const provenance = cleanProvenance(current, false);
    const rawFinishedAt = cleanTimestamp(now);
    const finishedAt =
      rawFinishedAt !== undefined &&
      (provenance.acquiredAt === undefined ||
        rawFinishedAt >= provenance.acquiredAt)
        ? rawFinishedAt
        : undefined;
    return {
      ...save,
      [key]: {
        stage: "finished",
        finish: action,
        ...provenance,
        ...(finishedAt !== undefined ? { finishedAt } : {}),
      },
      stash: { ...save.stash, [id]: (save.stash[id] ?? 0) + 1 },
    };
  }
  return null;
}

/**
 * Keep completed projects and their one-time stash grants across stale saves:
 * a project finished in `incoming` but not in `base` is adopted, and the piece
 * is added to the stash only if the base has none of it.
 */
export function mergeRestorationProjects<
  T extends RestorationProjects & { stash: Stash },
>(base: T, incoming: RestorationProjects): T {
  let result = base;
  for (const { key, finishes } of Object.values(RESTORATION_PROJECTS)) {
    const next = incoming[key];
    if (next?.stage !== "finished" || result[key]?.stage === "finished")
      continue;
    const item = finishes[next.finish === "natural" ? 0 : 1];
    const stash = result.stash[item]
      ? result.stash
      : { ...result.stash, [item]: 1 };
    result = { ...result, [key]: next, stash };
  }
  return result;
}
