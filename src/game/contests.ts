// Fishing contest (Marina Derby) save types and validator. Pure.

/** Most contest windows kept in the save; older ones are pruned after latching `trophy`. */
export const CONTEST_HISTORY = 8;

export type ContestWindow = {
  entered: boolean;
  kg: number | null;
};

export type ContestsSave = {
  windows: Record<string, ContestWindow>;
  trophy: boolean;
};

export const NO_CONTESTS: ContestsSave = { windows: {}, trophy: false };

/** Validates stored contest state, pruning `windows` to the last 8 after preserving `trophy`. */
export function cleanContests(value: unknown): ContestsSave {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return { windows: {}, trophy: false };
  }
  const rawWindows: unknown = Reflect.get(value, "windows");
  const trophy = Reflect.get(value, "trophy") === true;
  const entries: [string, ContestWindow][] = [];
  if (
    typeof rawWindows === "object" &&
    rawWindows !== null &&
    !Array.isArray(rawWindows)
  ) {
    for (const [id, entry] of Object.entries(rawWindows)) {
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
