// Device-local sky journal, part of `activities/stargazing`: which of the
// `SKY_TARGETS` the current player has recorded, kept in localStorage under a
// key derived from her stable profile. Read by `SkyPanel.tsx` (the UI) and
// `StarChart.tsx` (the apartment reward). Everything read from storage is
// validated (`cleanSkyJournal`, `cleanProfileId`) because it is untrusted.
import { account } from "../../../net/account.ts";
import { cleanProfileId, SAVE_KEY } from "../../../../game/save.ts";
import {
  cleanSkyJournal,
  SKY_TARGETS,
  observeSky,
  type SkyMoment,
  type SkyTarget,
} from "../../../../game/events/stargazing.ts";

/**
 * The storage key prefix for the current player: `daydaze-sky-v1:account:<id>`
 * for a signed-in account, `daydaze-sky-v1:<profileId>` from the local save's
 * validated `profileId`, else the shared `daydaze-sky-v1:guest` (also the
 * fallback when storage is unreadable).
 */
export function skyProfileKey(): string {
  const me = account.get().me;
  if (me && !me.isGuest) return `daydaze-sky-v1:account:${me.id}`;
  try {
    const save: unknown = JSON.parse(localStorage.getItem(SAVE_KEY) ?? "null");
    if (typeof save === "object" && save !== null && "profileId" in save) {
      const id = cleanProfileId(save.profileId);
      if (id) return `daydaze-sky-v1:${id}`;
    }
  } catch {
    // Storage may be disabled. The panel still works for the current visit.
  }
  return "daydaze-sky-v1:guest";
}

/**
 * The recorded targets for `key`: the union of the legacy array stored at
 * `key` itself and one-flag-per-target entries at `key:<id>` (the current
 * format), de-duplicated and cleaned. An unreadable or corrupt store reads as
 * empty.
 */
export function readSkyJournal(key = skyProfileKey()): SkyTarget[] {
  try {
    const legacy = cleanSkyJournal(
      JSON.parse(localStorage.getItem(key) ?? "[]"),
    );
    return [
      ...new Set([
        ...legacy,
        ...SKY_TARGETS.filter(
          ({ id }) => localStorage.getItem(`${key}:${id}`) === "1",
        ).map(({ id }) => id),
      ]),
    ];
  } catch {
    return [];
  }
}

/**
 * Record a sighting of `target` at `moment` for the profile `key`. Returns the
 * journal to show and whether it is safely stored. Refuses (`saved: false`,
 * fresh journal) when the profile changed since `key` was taken. Merges in
 * what other tabs wrote before judging. A target that is already recorded
 * is reported `saved: true` with nothing written; so is one the rules reject
 * as not visible at `moment` (the panel checks visibility first). A failed
 * write (storage disabled or full) is `saved: false`.
 */
export function keepSkySighting(
  local: SkyTarget[],
  target: SkyTarget,
  moment: SkyMoment,
  key = skyProfileKey(),
): { journal: SkyTarget[]; saved: boolean } {
  if (key !== skyProfileKey())
    return { journal: readSkyJournal(), saved: false };
  const journal = [...new Set([...readSkyJournal(key), ...local])];
  const next = observeSky(journal, target, moment);
  if (next === journal) return { journal, saved: true };
  try {
    // Independent immutable keys avoid a read/modify/write race across tabs.
    localStorage.setItem(`${key}:${target}`, "1");
    return { journal: next, saved: true };
  } catch {
    return { journal, saved: false };
  }
}
