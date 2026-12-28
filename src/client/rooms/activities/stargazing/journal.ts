// Device-local sky journal, keyed by the current player's stable save profile.
import { account } from "../../../net/account.ts";
import { cleanProfileId, SAVE_KEY } from "../../../../game/save.ts";
import {
  cleanSkyJournal,
  SKY_TARGETS,
  observeSky,
  type SkyMoment,
  type SkyTarget,
} from "../../../../game/events/stargazing.ts";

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
