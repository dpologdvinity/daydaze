// The hook that syncs a signed-in player's save with their account: pull on
// start, then push changes after a short delay.
import { useEffect, useMemo, useRef } from "react";
import { mergeFishJournals, type FishJournal } from "../../game/fishJournal.ts";
import {
  mergeStrainCollections,
  type StrainCollection,
} from "../../game/inventory.ts";
import {
  mergePhotoAssignments,
  type PhotoAssignmentId,
} from "../../game/photoAssignments.ts";
import { sameSaveIdentity, type SaveV1 } from "../../game/save.ts";
import {
  mergeCarMeetJournal,
  type CarMeetJournal,
} from "../../game/city/carMeets.ts";
import type { Adopt } from "./progress.ts";
import { acceptProgressRevision } from "./progressRevision.ts";
import {
  createSaveSync,
  mayPush,
  mergePlayerCloudSave,
} from "../../net/client/saveSync.ts";
import { account } from "./account.ts";
import { onlineSession } from "./online.ts";

/** Seconds between tries when the account's save won't load. */
const RETRY_MS = 15_000;

/**
 * Signed in, the account's save comes down first (on start-up and after a
 * login) and replaces the local one; only then does each change go up, a
 * few seconds later, and at once when the page is hidden, and the server's
 * XP and title in its reply replace ours. Guests' saves stay local.
 */
export function useCloudSave(
  save: SaveV1,
  onSave: (next: SaveV1 | ((current: SaveV1) => SaveV1)) => void,
  onProgress: Adopt,
) {
  const { me, cloudReady, busy } = account.use();
  const confirmedMeets = useRef<CarMeetJournal | undefined>(undefined);
  const confirmedJournal = useRef<FishJournal>({});
  const confirmedPhotos = useRef<PhotoAssignmentId[]>([]);
  const confirmedStrains = useRef<StrainCollection>([]);
  useEffect(() => {
    confirmedMeets.current = undefined;
    confirmedJournal.current = {};
    confirmedPhotos.current = [];
    confirmedStrains.current = [];
  }, [me?.id]);
  const sync = useMemo(
    () =>
      createSaveSync<SaveV1>({
        // the reply carries the server's XP and title, which replace ours,
        // unless we've switched to another account while it was in flight
        put: (value) => {
          const sent = account.get().me?.id;
          void onlineSession()
            ?.storeSave(value)
            .then((r) => {
              if (r.ok && sent === account.get().me?.id) {
                confirmedMeets.current = mergeCarMeetJournal(
                  confirmedMeets.current,
                  r.value.carMeets,
                );
                confirmedJournal.current = mergeFishJournals(
                  confirmedJournal.current,
                  r.value.fishJournal,
                );
                confirmedPhotos.current = mergePhotoAssignments(
                  confirmedPhotos.current,
                  r.value.photoAssignments ?? [],
                );
                confirmedStrains.current = mergeStrainCollections(
                  confirmedStrains.current,
                  r.value.strainCollection,
                );
                if (
                  sent !== undefined &&
                  acceptProgressRevision(sent, r.progressRev)
                ) {
                  onProgress(
                    r.progressRev !== undefined
                      ? { ...r.value.progression, rev: r.progressRev }
                      : r.value.progression,
                  );
                }
                onSave((current) => {
                  if (!sameSaveIdentity(current, r.value)) return current;
                  const carMeets = mergeCarMeetJournal(
                    current.carMeets,
                    r.value.carMeets,
                  );
                  const fishJournal = mergeFishJournals(
                    current.fishJournal,
                    r.value.fishJournal,
                  );
                  const strainCollection = mergeStrainCollections(
                    current.strainCollection,
                    r.value.strainCollection,
                  );
                  const beforePhotos = current.photoAssignments ?? [];
                  const photoAssignments = mergePhotoAssignments(
                    beforePhotos,
                    r.value.photoAssignments ?? [],
                  );
                  return carMeets === current.carMeets &&
                    fishJournal === current.fishJournal &&
                    photoAssignments === beforePhotos &&
                    strainCollection === current.strainCollection
                    ? current
                    : {
                        ...current,
                        fishJournal,
                        strainCollection,
                        ...(carMeets ? { carMeets } : {}),
                        ...(photoAssignments.length
                          ? { photoAssignments }
                          : {}),
                      };
                });
              }
            });
        },
        delayMs: 4000,
        timers: {
          set: (fn, ms) => window.setTimeout(fn, ms),
          clear: (id) => window.clearTimeout(id),
        },
      }),
    [onProgress, onSave],
  );
  const latestSaveRef = useRef(save);
  useEffect(() => {
    latestSaveRef.current = save;
  }, [save]);
  // an account whose save hasn't come down yet: fetch it, retrying
  const loadAs = me && !me.isGuest && !cloudReady && !busy ? me.name : null;
  useEffect(() => {
    if (loadAs === null) return;
    let live = true;
    // Preserve the initial pre-fetch baseline across retries so edits made
    // during a failed fetch or retry delay are still merged when it succeeds.
    const base = latestSaveRef.current;
    const load = async () => {
      const cloud = await onlineSession()
        ?.cloudSave(loadAs)
        // a rejected fetch is retried like a failed one
        .catch(() => undefined);
      if (!live) return;
      if (cloud?.ok) {
        const activeId = account.get().me?.id;
        const adoptCloudProgress = activeId
          ? acceptProgressRevision(activeId, cloud.progressRev)
          : true;
        confirmedMeets.current = cloud.value.carMeets;
        confirmedJournal.current = cloud.value.fishJournal;
        confirmedPhotos.current = cloud.value.photoAssignments ?? [];
        confirmedStrains.current = cloud.value.strainCollection;
        onSave((current) => {
          const { save: next, dirty } = mergePlayerCloudSave(
            base,
            current,
            cloud.value,
          );
          const withProgress = adoptCloudProgress
            ? next
            : { ...next, progression: current.progression };
          // Fishing discoveries are monotonic. Keep both local and cloud
          // records when the save belongs to this same player.
          const fishJournal =
            current.name === cloud.value.name
              ? mergeFishJournals(
                  mergeFishJournals(
                    cloud.value.fishJournal,
                    withProgress.fishJournal,
                  ),
                  current.fishJournal,
                )
              : withProgress.fishJournal;
          const merged =
            fishJournal === withProgress.fishJournal
              ? withProgress
              : { ...withProgress, fishJournal };
          if (dirty || merged !== withProgress) sync.push(merged);
          return merged;
        });
        account.set({ cloudReady: true });
      } else timer = window.setTimeout(() => void load(), RETRY_MS);
    };
    let timer = window.setTimeout(() => void load(), 0);
    return () => {
      live = false;
      window.clearTimeout(timer);
    };
  }, [loadAs, onSave, sync]);
  const pushing = mayPush(me, cloudReady);
  useEffect(() => {
    if (pushing) sync.push(save);
  }, [save, pushing, sync]);
  useEffect(() => {
    if (!pushing) return;
    const timer = window.setInterval(() => {
      const local = latestSaveRef.current;
      if (
        mergePhotoAssignments(
          confirmedPhotos.current,
          local.photoAssignments ?? [],
        ) !== confirmedPhotos.current ||
        mergeCarMeetJournal(confirmedMeets.current, local.carMeets) !==
          confirmedMeets.current ||
        mergeFishJournals(confirmedJournal.current, local.fishJournal) !==
          confirmedJournal.current ||
        mergeStrainCollections(
          confirmedStrains.current,
          local.strainCollection,
        ) !== confirmedStrains.current
      ) {
        const sent = account.get().me?.id;
        void onlineSession()
          ?.storeSave(local, true)
          .then((r) => {
            if (r.ok && sent === account.get().me?.id) {
              confirmedMeets.current = mergeCarMeetJournal(
                confirmedMeets.current,
                r.value.carMeets,
              );
              onSave((current) => {
                if (!sameSaveIdentity(current, r.value)) return current;
                const carMeets = mergeCarMeetJournal(
                  current.carMeets,
                  r.value.carMeets,
                );
                return carMeets && carMeets !== current.carMeets
                  ? { ...current, carMeets }
                  : current;
              });
              confirmedJournal.current = mergeFishJournals(
                confirmedJournal.current,
                r.value.fishJournal,
              );
              onSave((current) => {
                if (!sameSaveIdentity(current, r.value)) return current;
                const before = current.photoAssignments ?? [];
                const photoAssignments = mergePhotoAssignments(
                  before,
                  r.value.photoAssignments ?? [],
                );
                return before === photoAssignments
                  ? current
                  : { ...current, photoAssignments };
              });
              confirmedPhotos.current = mergePhotoAssignments(
                confirmedPhotos.current,
                r.value.photoAssignments ?? [],
              );
              if (
                sent !== undefined &&
                acceptProgressRevision(sent, r.progressRev)
              ) {
                onProgress(
                  r.progressRev !== undefined
                    ? { ...r.value.progression, rev: r.progressRev }
                    : r.value.progression,
                );
              }
              confirmedStrains.current = mergeStrainCollections(
                confirmedStrains.current,
                r.value.strainCollection,
              );
            }
          })
          .catch(() => undefined);
      }
    }, RETRY_MS);
    return () => window.clearInterval(timer);
  }, [pushing, onProgress, onSave]);
  useEffect(() => {
    if (!pushing) return sync.cancel();
    const hide = () => sync.flush();
    window.addEventListener("pagehide", hide);
    return () => window.removeEventListener("pagehide", hide);
  }, [pushing, sync]);
}
