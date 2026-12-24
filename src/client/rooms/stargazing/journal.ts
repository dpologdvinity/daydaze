// Device-local sky journal, keyed by the current player's stable save profile.
import { account } from "../../net/account.ts";
import { cleanProfileId, SAVE_KEY } from "../../../game/save.ts";
import {
  cleanSkyJournal,
  observeSky,
  type SkyMoment,
  type SkyTarget,
} from "../../../game/stargazing.ts";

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

export function readSkyJournal(key = skyProfileKey()): SkyTarget[] {
  try {
    return cleanSkyJournal(JSON.parse(localStorage.getItem(key) ?? "[]"));
  } catch {
    return [];
  }
}

export function keepSkySighting(
  local: SkyTarget[],
  target: SkyTarget,
  moment: SkyMoment,
  key = skyProfileKey(),
): SkyTarget[] {
  if (key !== skyProfileKey()) return readSkyJournal();
  const stored = readSkyJournal(key);
  const journal = [...new Set([...stored, ...local])];
  const next = observeSky(journal, target, moment);
  try {
    localStorage.setItem(key, JSON.stringify(next));
  } catch {
    // Retain the sighting in panel state even if storage is unavailable.
  }
  return next;
}
