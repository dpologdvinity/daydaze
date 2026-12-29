// Fishing contest (Marina Derby) save types and validator. Pure.

/** Most contest windows kept in the save; older ones are pruned after latching `trophy`. */
export const CONTEST_HISTORY = 8;

/** One derby window's result. */
export type ContestWindow = {
  /** She entered the window. */
  entered: boolean;
  /** Her best catch in it, kilograms; null for none. */
  kg: number | null;
};

/** The persisted contest state. */
export type ContestsSave = {
  /** Results by window id; ids sort in time order, so pruning keeps the newest. */
  windows: Record<string, ContestWindow>;
  /** The derby trophy, latched for good once won (survives pruning). */
  trophy: boolean;
};

// The empty save (copied before use so callers never share `windows`).
const NO_CONTESTS: ContestsSave = { windows: {}, trophy: false };

/** Validates stored contest state, pruning `windows` to the last 8 after preserving `trophy`. */
export function cleanContests(value: unknown): ContestsSave {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return { ...NO_CONTESTS, windows: {} };
  }
  const rawWindows: unknown = Reflect.get(value, "windows");
  const trophy = Reflect.get(value, "trophy") === true;
  // Keep only well-formed windows; anything malformed is silently dropped.
  const entries: [string, ContestWindow][] = [];
  if (
    typeof rawWindows === "object" &&
    rawWindows !== null &&
    !Array.isArray(rawWindows)
  ) {
    for (const [id, entry] of Object.entries(rawWindows)) {
      // window ids are short strings; reject empty or oversized keys
      if (id.length === 0 || id.length > 64) continue;
      if (typeof entry !== "object" || entry === null) continue;
      const entered: unknown = Reflect.get(entry, "entered");
      const kg: unknown = Reflect.get(entry, "kg");
      if (typeof entered !== "boolean") continue;
      if (
        kg !== null &&
        !(typeof kg === "number" && Number.isFinite(kg) && kg >= 0)
      ) {
        continue;
      }
      entries.push([id, { entered, kg }]);
    }
  }
  // sort by id so the newest windows are last, then keep the last CONTEST_HISTORY
  entries.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  const kept =
    entries.length > CONTEST_HISTORY
      ? entries.slice(-CONTEST_HISTORY)
      : entries;
  return {
    windows: Object.fromEntries(kept),
    trophy,
  };
}
