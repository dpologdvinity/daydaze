// The thrift restoration steps, their provenance, and their one-time placeable reward.
import { spend } from "../economy/wallet.ts";
import type { Stash } from "../home/stash.ts";

export const ANTIQUE_PRICE = 25;
export const DEFAULT_RESTORATION_SOURCE = "Thrift Temple";
export const MAX_PROVENANCE_SOURCE_LEN = 64;
const MAX_DATE_MS = 8_640_000_000_000_000;
export const RESTORED_TABLES = [
  "restored-natural-table",
  "restored-walnut-table",
] as const;

export const RESTORED_CABINETS = [
  "restored-natural-cabinet",
  "restored-walnut-cabinet",
] as const;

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
export type RestorationProjectId = keyof typeof RESTORATION_PROJECTS;
export const RESTORATION_IDS = ["table", "cabinet"] as const;

export type RestorationProjects = {
  restoration?: Restoration;
  cabinetRestoration?: Restoration;
};

export type RestorationFinish = "natural" | "walnut";
export type RestorationStage = "worn" | "cleaned" | "sanded" | "finished";

export type RestorationProvenance = {
  /** Where the piece was acquired (for example, "Thrift Temple"). */
  source?: string;
  /** Epoch milliseconds when the piece was bought. */
  acquiredAt?: number;
  /** Epoch milliseconds when the restoration was finished. */
  finishedAt?: number;
};

export type Restoration =
  | ({ stage: "worn" | "cleaned" | "sanded" } & RestorationProvenance)
  | ({ stage: "finished"; finish: RestorationFinish } & RestorationProvenance);

export type RestorationAction = "buy" | "clean" | "sand" | RestorationFinish;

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

function hasControlChars(text: string): boolean {
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    if (code < 0x20 || code === 0x7f) return true;
  }
  return false;
}

function readField(value: object, key: string): unknown {
  return key in value ? Reflect.get(value, key) : undefined;
}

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

function cleanTimestamp(value: unknown): number | undefined {
  return typeof value === "number" &&
    Number.isSafeInteger(value) &&
    value > 0 &&
    value <= MAX_DATE_MS
    ? value
    : undefined;
}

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

function formatUtcDate(timestamp: number): string {
  const date = new Date(timestamp);
  return `${SHORT_MONTHS[date.getUTCMonth()]} ${date.getUTCDate()}, ${date.getUTCFullYear()}`;
}

/** Formats a restoration project's provenance summary deterministically. */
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

/** Keep completed projects and their one-time stash grants across stale saves. */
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
