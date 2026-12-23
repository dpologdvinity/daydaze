// The hook that syncs a signed-in player's save with their account: pull on
// start, then push changes after a short delay.
import { useEffect, useMemo, useRef } from "react";
import { mergeFishJournals, type FishJournal } from "../../game/fishJournal.ts";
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
  const confirmedJournal = useRef<FishJournal>({});
  useEffect(() => {
    confirmedJournal.current = {};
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
                confirmedJournal.current = mergeFishJournals(
                  confirmedJournal.current,
                  r.value.fishJournal,
                );
                onProgress(r.value.progression);
                onSave((current) => {
                  if (current.name !== r.value.name) return current;
                  const fishJournal = mergeFishJournals(
                    current.fishJournal,
                    r.value.fishJournal,
                  );
                  return fishJournal === current.fishJournal
                    ? current
                    : { ...current, fishJournal };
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
        confirmedJournal.current = cloud.value.fishJournal;
        onSave((current) => {
          const { save: next, dirty } = mergeCloudSave(
            base,
            current,
            cloud.value,
            ["progression"],
          );
          // Fishing discoveries are monotonic. Keep both local and cloud
          // records when the save belongs to this same player.
          const fishJournal =
            current.name === cloud.value.name
              ? mergeFishJournals(
                  mergeFishJournals(cloud.value.fishJournal, next.fishJournal),
                  current.fishJournal,
                )
              : next.fishJournal;
          const merged =
            fishJournal === next.fishJournal ? next : { ...next, fishJournal };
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
  useEffect(() => {
    if (!pushing) return;
    const timer = window.setInterval(() => {
      const local = latestSaveRef.current;
      if (
        mergeFishJournals(confirmedJournal.current, local.fishJournal) !==
        confirmedJournal.current
      ) {
        const sent = account.get().me?.id;
        void onlineSession()
          ?.storeSave(local, true)
          .then((r) => {
            if (r.ok && sent === account.get().me?.id) {
              confirmedJournal.current = mergeFishJournals(
                confirmedJournal.current,
                r.value.fishJournal,
              );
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
