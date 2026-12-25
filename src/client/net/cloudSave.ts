// The hook that syncs a signed-in player's save with their account: pull on
// start, then push changes after a short delay.
import { useCallback, useEffect, useMemo, useRef } from "react";
import {
  earnedHobbyMilestones,
  mergeHobbyRecords,
} from "../../game/progression/hobbyMilestones.ts";
import { adoptHobbyPrizeState } from "../../game/progression/hobbyRewards.ts";
import { mergePhotoAssignments } from "../../game/photoAssignments.ts";
import { sameSaveIdentity, type SaveV1 } from "../../game/save.ts";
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
  const confirmedHobbies = useRef(new Set<string>());
  const confirmed = useRef<SaveV1 | null>(null);
  useEffect(() => {
    confirmed.current = null;
    confirmedHobbies.current = new Set();
  }, [me?.id]);
  const accept = useCallback(
    (value: SaveV1, sent: string | undefined, rev?: number) => {
      if (sent !== account.get().me?.id) return;
      for (const id of value.progression.hobbies)
        confirmedHobbies.current.add(id);
      const known = confirmed.current;
      const knownPhotos = known?.photoAssignments ?? [];
      const photos = mergePhotoAssignments(
        knownPhotos,
        value.photoAssignments ?? [],
      );
      const hobbies = known ? mergeHobbyRecords(known, value) : value;
      confirmed.current =
        photos === knownPhotos || !photos.length
          ? hobbies
          : { ...hobbies, photoAssignments: photos };
      if (sent !== undefined && acceptProgressRevision(sent, rev))
        onProgress(
          rev === undefined ? value.progression : { ...value.progression, rev },
        );
      onSave((current) => {
        if (!sameSaveIdentity(current, value)) return current;
        const before = current.photoAssignments ?? [];
        const photoAssignments = mergePhotoAssignments(
          before,
          value.photoAssignments ?? [],
        );
        const merged = mergeHobbyRecords(
          adoptHobbyPrizeState(current, {
            hobbyCoins: value.hobbyCoins ?? 0,
          }),
          value,
        );
        return photoAssignments === before
          ? merged
          : { ...merged, photoAssignments };
      });
    },
    [onProgress, onSave],
  );
  const sync = useMemo(
    () =>
      createSaveSync<SaveV1>({
        // the reply carries the server's XP and title, which replace ours,
        // unless we've switched to another account while it was in flight
        put: (value) => {
          const sent = me?.id;
          const owner = account.get();
          if (
            !sent ||
            owner.me?.id !== sent ||
            owner.busy ||
            owner.me.name !== value.name
          )
            return;
          void onlineSession()
            ?.storeSave(value)
            .then((r) => {
              if (r.ok) accept(r.value, sent, r.progressRev);
            });
        },
        delayMs: 4000,
        timers: {
          set: (fn, ms) => window.setTimeout(fn, ms),
          clear: (id) => window.clearTimeout(id),
        },
      }),
    [accept, me?.id],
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
        confirmedHobbies.current = new Set(cloud.value.progression.hobbies);
        confirmed.current = cloud.value;
        onSave((current) => {
          const { save: next, dirty } = mergePlayerCloudSave(
            base,
            current,
            cloud.value,
            ["progression", "hobbyCoins"],
          );
          const withProgress = adoptCloudProgress
            ? next
            : { ...next, progression: current.progression };
          const wallet =
            current.name === cloud.value.name && current.coins !== base.coins
              ? adoptHobbyPrizeState(
                  { ...withProgress, hobbyCoins: current.hobbyCoins ?? 0 },
                  { hobbyCoins: cloud.value.hobbyCoins ?? 0 },
                )
              : withProgress;
          const merged =
            current.name === cloud.value.name
              ? mergeHobbyRecords(
                  mergeHobbyRecords(wallet, cloud.value),
                  current,
                )
              : wallet;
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
  const pushing = mayPush(me, cloudReady) && !busy && save.name === me?.name;
  useEffect(() => {
    if (pushing) sync.push(save);
  }, [save, pushing, sync]);
  // A failed or interrupted upload leaves its completed milestone in the saved
  // journal. Retrying the upload is safe because the server owns paid claims.
  useEffect(() => {
    if (!pushing) return;
    const timer = window.setInterval(() => {
      const current = latestSaveRef.current;
      if (
        !confirmed.current ||
        mergeHobbyRecords(confirmed.current, current) !== confirmed.current ||
        mergePhotoAssignments(
          confirmed.current.photoAssignments ?? [],
          current.photoAssignments ?? [],
        ).length > (confirmed.current.photoAssignments ?? []).length ||
        earnedHobbyMilestones(current).some(
          (milestone) => !confirmedHobbies.current.has(milestone.id),
        )
      ) {
        const owner = account.get();
        const sent = owner.me?.id;
        if (!sent || owner.busy || owner.me?.name !== current.name) return;
        void onlineSession()
          ?.storeSave(current, confirmed.current !== null)
          .then((r) => {
            if (r.ok) accept(r.value, sent, r.progressRev);
          })
          .catch(() => undefined);
      }
    }, RETRY_MS);
    return () => window.clearInterval(timer);
  }, [pushing, accept]);
  useEffect(() => {
    if (!pushing) return sync.cancel();
    const hide = () => sync.flush();
    window.addEventListener("pagehide", hide);
    return () => window.removeEventListener("pagehide", hide);
  }, [pushing, sync]);
}
