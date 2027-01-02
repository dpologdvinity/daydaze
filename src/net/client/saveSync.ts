// A signed-in player's save goes up to the server a few seconds after the
// last change, so a burst of edits (dressing up, decorating) is one upload.
// Also holds the pure rules for merging a fetched cloud save with local edits.
// Used by the client's save loop; api.ts does the actual PUT/GET.
import { mergeStrainCollections } from "../../game/economy/inventory.ts";
import { mergePhotoAssignments } from "../../game/photo/photoAssignments.ts";
import { sameSaveIdentity, type SaveV1 } from "../../game/save.ts";
import { mergeCarMeetJournal } from "../../game/city/traffic/carMeets.ts";
import {
  mergePerfumerySave,
  missingPerfumeryRuns,
} from "../../game/hobbies/perfumery.ts";
import { mergeHobbyUpload } from "../../game/progression/hobbyMilestones.ts";
import { mergeSecretJournals } from "../../game/hobbies/secretChains.ts";

/** Injected timer functions (setTimeout/clearTimeout in the browser; fakes in tests). */
type Timers = {
  set: (fn: () => void, ms: number) => number;
  clear: (id: number) => void;
};

/**
 * A debouncer for save uploads: `push` replaces the waiting value and restarts
 * the `delayMs` timer; `flush` uploads now (for example on page hide, where
 * `put` gets `unloading = true` so the request can outlive the page);
 * `cancel` discards the waiting value (sign-out).
 */
export function createSaveSync<T>({
  put,
  delayMs,
  timers,
}: {
  put: (value: T, unloading: boolean) => void;
  delayMs: number;
  timers: Timers;
}) {
  // The newest value not yet uploaded; wrapped so a falsy T still counts as waiting.
  let waiting: { value: T } | null = null;
  let timer: number | null = null;
  // Clears the pending timer without touching the waiting value.
  const stop = () => {
    if (timer !== null) timers.clear(timer);
    timer = null;
  };
  const flush = (unloading = false) => {
    stop();
    if (!waiting) return;
    const { value } = waiting;
    waiting = null;
    put(value, unloading);
  };
  return {
    push(value: T) {
      waiting = { value };
      stop();
      timer = timers.set(() => flush(), delayMs);
    },
    flush,
    cancel() {
      stop();
      waiting = null;
    },
  };
}

/** Saves go up only for an account, and only once its own cloud save has
 * come down: a stale local save must never overwrite the account's. */
export function mayPush(
  me: { isGuest: boolean } | null,
  cloudReady: boolean,
): boolean {
  return !!me && !me.isGuest && cloudReady;
}

/** Whether the account's save stays loaded across a refresh of who we are:
 * yes for the same account (a room change), no for anyone else. */
export function stillReady(
  before: { id: string } | null,
  ready: boolean,
  after: { id: string } | null,
): boolean {
  return ready && !!before && !!after && before.id === after.id;
}

/**
 * Merges a fetched cloud save with any local edits made while the fetch was
 * pending. Any top-level key changed between `base` (captured before fetch)
 * and `current` wins over `cloud`, except `serverOwned` keys which always
 * come from `cloud`.
 */
export function mergeCloudSave<T extends object>(
  base: T,
  current: T,
  cloud: T,
  serverOwned: readonly string[] = [],
): { save: T; dirty: boolean } {
  if (JSON.stringify(current) === JSON.stringify(base)) {
    return { save: cloud, dirty: false };
  }
  const merged: T = { ...cloud };
  const keys = new Set([
    ...Object.keys(base),
    ...Object.keys(current),
    ...Object.keys(cloud),
  ]);
  let dirty = false;
  for (const key of keys) {
    if (serverOwned.includes(key)) continue;
    const hadBefore = Object.hasOwn(base, key);
    const hasNow = Object.hasOwn(current, key);
    const before = hadBefore
      ? JSON.stringify(Reflect.get(base, key))
      : undefined;
    const now = hasNow ? JSON.stringify(Reflect.get(current, key)) : undefined;
    if (now !== before) {
      if (hasNow) Reflect.set(merged, key, Reflect.get(current, key));
      else Reflect.deleteProperty(merged, key);
      dirty = true;
    }
  }
  return { save: merged, dirty };
}

/**
 * Merges a fetched player cloud save with local edits made while the fetch was
 * pending. Keeps `coins` and `courier` escrow coherent:
 * - On an account switch (`current.name !== cloud.name`), `coins` and `courier`
 *   always come from `cloud` so one account's wallet/contract never leaks into
 *   another.
 * - On the same account, divergent active courier runs resolve authoritatively
 *   to `cloud` for both `coins` and `courier`.
 * - Otherwise local coin changes apply as a delta onto `cloud.coins` (floored
 *   at 0) so a remote courier deposit or reward is never overwritten.
 * Newly collected strains are additive. Retain unconfirmed discoveries for
 * the same player, and only discoveries during the fetch on an account switch.
 */
export function mergePlayerCloudSave(
  base: SaveV1,
  current: SaveV1,
  cloud: SaveV1,
  serverOwned: readonly string[] = [],
): { save: SaveV1; dirty: boolean } {
  const merged = mergeCloudSave(base, current, cloud, [
    "progression",
    "strainCollection",
    ...serverOwned,
    "photoAssignments",
    "carMeets",
    "secretChains",
    "perfumery",
    "coins",
    "courier",
  ]);
  const sameAccount = current.name === cloud.name;
  let coins = cloud.coins;
  let courier = cloud.courier;
  let walletDirty = false;

  if (sameAccount) {
    const coinsChanged = current.coins !== base.coins;
    const courierChanged =
      JSON.stringify(current.courier) !== JSON.stringify(base.courier);
    const sameCurrentCloudRun =
      JSON.stringify(current.courier.run) === JSON.stringify(cloud.courier.run);
    const sameBaseCloudRun =
      JSON.stringify(base.courier.run) === JSON.stringify(cloud.courier.run);
    const bothActiveDivergent =
      current.courier.run !== null &&
      cloud.courier.run !== null &&
      !sameCurrentCloudRun;
    const cloudReplacedLocalRun =
      cloud.courier.run !== null &&
      current.courier.run === null &&
      base.courier.run !== null &&
      !sameBaseCloudRun;

    if (!bothActiveDivergent && !cloudReplacedLocalRun) {
      if (coinsChanged) {
        const reconciled = Math.max(
          0,
          cloud.coins + (current.coins - base.coins),
        );
        if (reconciled !== cloud.coins) {
          coins = reconciled;
          walletDirty = true;
        }
      }
      const localFinishedCloudRun =
        cloud.courier.run !== null &&
        current.courier.run === null &&
        sameBaseCloudRun;
      if (
        courierChanged &&
        (cloud.courier.run === null || localFinishedCloudRun)
      ) {
        courier = current.courier;
        if (JSON.stringify(courier) !== JSON.stringify(cloud.courier)) {
          walletDirty = true;
        }
      }
    }
  }

  const added = sameAccount
    ? current.strainCollection
    : current.strainCollection.filter(
        (id) => !base.strainCollection.includes(id),
      );
  const strainCollection = mergeStrainCollections(
    cloud.strainCollection,
    added,
  );
  const strainsDirty = strainCollection !== cloud.strainCollection;
  const carMeets = sameSaveIdentity(current, cloud)
    ? mergeCarMeetJournal(cloud.carMeets, current.carMeets)
    : cloud.carMeets;
  const meetsDirty = carMeets !== cloud.carMeets;
  // This permanent journal belongs to the player, even if their save changes
  // while loading another account. Only same-player records merge.
  const secretChains = sameSaveIdentity(current, cloud)
    ? mergeSecretJournals(cloud.secretChains, current.secretChains)
    : cloud.secretChains;
  const secretsDirty = secretChains !== cloud.secretChains;
  // A same-player fragrance ledger retains affordable local receipts, while
  // the cloud's debits remain canonical. Profile switches carry neither.
  const samePlayer = sameSaveIdentity(current, cloud);
  const reconcilePerfume =
    samePlayer &&
    (missingPerfumeryRuns(current.perfumery, cloud.perfumery) ||
      missingPerfumeryRuns(cloud.perfumery, current.perfumery));
  const perfumeSave = reconcilePerfume
    ? mergeHobbyUpload(cloud, current, false)
    : samePlayer
      ? mergePerfumerySave(cloud, current.perfumery)
      : cloud;
  const perfumery = perfumeSave.perfumery;
  const perfumeryDirty = perfumery !== cloud.perfumery;
  const perfumeGardenDirty =
    reconcilePerfume &&
    merged.save.garden.produce !== perfumeSave.garden.produce;
  const cloudPhotos = cloud.photoAssignments ?? [];
  const incomingPhotos = sameSaveIdentity(current, cloud)
    ? (current.photoAssignments ?? [])
    : [];
  const photoAssignments = mergePhotoAssignments(cloudPhotos, incomingPhotos);
  const photosDirty = photoAssignments !== cloudPhotos;
  if (
    !walletDirty &&
    !strainsDirty &&
    !meetsDirty &&
    !photosDirty &&
    !secretsDirty &&
    !perfumeryDirty &&
    !perfumeGardenDirty
  )
    return merged;
  return {
    save: {
      ...merged.save,
      ...(walletDirty ? { coins, courier } : {}),
      ...(strainsDirty ? { strainCollection } : {}),
      ...(photosDirty ? { photoAssignments } : {}),
      ...(carMeets ? { carMeets } : {}),
      ...(secretChains ? { secretChains } : {}),
      ...(perfumeryDirty ? { perfumery } : {}),
      ...(perfumeGardenDirty
        ? {
            garden: {
              ...merged.save.garden,
              produce: perfumeSave.garden.produce,
            },
          }
        : {}),
    },
    // Any flag set means the cloud copy needs this save pushed back.
    dirty: [
      merged.dirty,
      walletDirty,
      strainsDirty,
      meetsDirty,
      secretsDirty,
      perfumeryDirty,
      perfumeGardenDirty,
      photosDirty,
    ].some(Boolean),
  };
}
