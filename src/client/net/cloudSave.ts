// The hook that syncs a signed-in player's save with their account: pull on
// start, then push changes after a short delay.
import { useEffect, useMemo, useRef } from "react";
import {
  earnedHobbyMilestones,
  mergeHobbyRecords,
} from "../../game/progression/hobbyMilestones.ts";
import type { SaveV1 } from "../../game/save.ts";
import type { Adopt } from "./progress.ts";
import {
  createSaveSync,
  mayPush,
  mergeCloudSave,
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
                for (const id of r.value.progression.hobbies)
                  confirmedHobbies.current.add(id);
                confirmed.current = confirmed.current
                  ? mergeHobbyRecords(r.value, confirmed.current)
                  : r.value;
                onProgress(r.value.progression);
                onSave((current) =>
                  current.name === r.value.name
                    ? mergeHobbyRecords(current, r.value)
                    : current,
                );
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
        confirmedHobbies.current = new Set(cloud.value.progression.hobbies);
        confirmed.current = cloud.value;
        onSave((current) => {
          const { save: next, dirty } = mergeCloudSave(
            base,
            current,
            cloud.value,
            ["progression"],
          );
          const merged =
            current.name === cloud.value.name
              ? mergeHobbyRecords(mergeHobbyRecords(next, cloud.value), current)
              : next;
          if (dirty || merged !== next) sync.push(merged);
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
  // A failed or interrupted upload leaves its completed milestone in the saved
  // journal. Retrying the upload is safe because the server owns paid claims.
  useEffect(() => {
    if (!pushing) return;
    const timer = window.setInterval(() => {
      const current = latestSaveRef.current;
      if (
        (confirmed.current &&
          mergeHobbyRecords(confirmed.current, current) !==
            confirmed.current) ||
        earnedHobbyMilestones(current).some(
          (milestone) => !confirmedHobbies.current.has(milestone.id),
        )
      ) {
        const sent = account.get().me?.id;
        void onlineSession()
          ?.storeSave(current, true)
          .then((r) => {
            if (r.ok && sent === account.get().me?.id) {
              confirmed.current = confirmed.current
                ? mergeHobbyRecords(r.value, confirmed.current)
                : r.value;
              for (const id of r.value.progression.hobbies)
                confirmedHobbies.current.add(id);
            }
          })
          .catch(() => undefined);
      }
    }, RETRY_MS);
    return () => window.clearInterval(timer);
  }, [pushing]);
  useEffect(() => {
    if (!pushing) return sync.cancel();
    const hide = () => sync.flush();
    window.addEventListener("pagehide", hide);
    return () => window.removeEventListener("pagehide", hide);
  }, [pushing, sync]);
}
