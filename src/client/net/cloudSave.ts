// The hook that syncs a signed-in player's save with their account: pull on
// start, then push changes after a short delay. Mounted once by the app shell.
// The merge rules (what the server's copy wins, what local edits survive) live
// in `src/net/client/saveSync.ts` and `src/game/progression/`; this file wires
// them to React state, timers and the session.
import { RESTORATION_PROJECTS } from "../../game/hobbies/restoration.ts";
import { useCallback, useEffect, useMemo, useRef } from "react";
import {
  earnedHobbyMilestones,
  earnedHobbyScores,
  mergeHobbyRecords,
  mergeHobbyUpload,
  rebaseHobbyMaterials,
} from "../../game/progression/hobbyMilestones.ts";
import { missingPerfumeryRuns } from "../../game/hobbies/perfumery.ts";
import { missingCraftRuns } from "../../game/hobbies/crafting.ts";
import { mergeStrainCollections } from "../../game/economy/inventory.ts";
import { missingCookingRuns } from "../../game/hobbies/cooking.ts";
import { adoptHobbyPrizeState } from "../../game/progression/hobbyRewards.ts";
import { prizeDesk } from "../ui/state/prizeDesk.ts";
import { notifyScoreLanded } from "../ui/state/weeklyBoardStore.ts";
import { sameSaveIdentity, type SaveV1 } from "../../game/save.ts";
import { mergeCarMeetJournal } from "../../game/city/traffic/carMeets.ts";
import { mergePhotoAssignments } from "../../game/photo/photoAssignments.ts";
import type { Adopt } from "./progress.ts";
import { acceptProgressRevision } from "./progressRevision.ts";
import {
  createSaveSync,
  mayPush,
  mergePlayerCloudSave,
} from "../../net/client/saveSync.ts";
import { account } from "./account.ts";
import { onlineSession } from "./online.ts";

/** Milliseconds (15 s) between tries when the account's save won't load, and
 * between sweeps that re-upload progress the server has not confirmed yet. */
const RETRY_MS = 15_000;

/** True when `current` holds a photography assignment the account has not confirmed. */
function photosBehind(confirmed: SaveV1, current: SaveV1): boolean {
  const known = confirmed.photoAssignments ?? [];
  return mergePhotoAssignments(known, current.photoAssignments ?? []) !== known;
}

/**
 * Signed in, the account's save comes down first (on start-up and after a
 * login) and is merged with the local one (local edits made while it loaded
 * are kept); only then does each change go up, 4 seconds after the last
 * one, and at once on `pagehide`. The server's XP and title in its reply
 * replace ours. Guests' saves stay local.
 *
 * `save` is the live save, `onSave` updates it (functional form allowed),
 * and `onProgress` adopts the server-owned progression from a reply. Replies
 * for an account other than the current one are dropped (`accept`).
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
    (
      value: SaveV1,
      sent: string | undefined,
      uploaded: SaveV1,
      rev?: number,
    ) => {
      if (sent !== account.get().me?.id) return;
      for (const id of value.progression.hobbies)
        confirmedHobbies.current.add(id);
      if (
        earnedHobbyScores(value).some(
          (entry) =>
            !confirmed.current ||
            !earnedHobbyScores(confirmed.current).some(
              (prior) => prior.game === entry.game && prior.id === entry.id,
            ),
        )
      )
        notifyScoreLanded();
      const meets = mergeCarMeetJournal(
        confirmed.current?.carMeets,
        value.carMeets,
      );
      const photos = mergePhotoAssignments(
        confirmed.current?.photoAssignments ?? [],
        value.photoAssignments ?? [],
      );
      confirmed.current = confirmed.current
        ? {
            ...value,
            ...(meets ? { carMeets: meets } : {}),
            ...(photos.length ? { photoAssignments: photos } : {}),
            strainCollection: mergeStrainCollections(
              value.strainCollection,
              confirmed.current.strainCollection,
            ),
          }
        : value;
      const card = prizeDesk.get();
      if (card.hobbyReceiptId && card.shown) {
        const matches = (entry: { game: string; id: string }) =>
          entry.id === card.hobbyReceiptId && entry.game === card.shown?.game;
        if (earnedHobbyScores(value).some(matches))
          prizeDesk.set({
            hobbyReceiptId: null,
            note: "Saved to your account.",
          });
        else if (earnedHobbyScores(uploaded).some(matches))
          prizeDesk.set({
            hobbyReceiptId: null,
            shown: { ...card.shown, coins: 0, best: false },
            challenge: 0,
            xp: 0,
            note: "This completion could not be saved after your account changed elsewhere.",
          });
      }
      const fresh = sent !== undefined && acceptProgressRevision(sent, rev);
      if (fresh)
        onProgress(
          rev === undefined ? value.progression : { ...value.progression, rev },
        );
      onSave((current) => {
        if (!sameSaveIdentity(current, value)) return current;
        // Apply the accepted pantry and replay only post-upload edits.
        const changed =
          JSON.stringify(uploaded.cooking) !== JSON.stringify(value.cooking) ||
          JSON.stringify(uploaded.crafts) !== JSON.stringify(value.crafts) ||
          JSON.stringify(uploaded.perfumery) !==
            JSON.stringify(value.perfumery);
        const base =
          fresh && changed
            ? rebaseHobbyMaterials(uploaded, current, value)
            : current;
        const merged = mergeHobbyRecords(
          value.hobbyCoins === undefined
            ? base
            : adoptHobbyPrizeState(base, {
                ...value,
                hobbyCoins: value.hobbyCoins,
              }),
          { ...value, perfumery: undefined },
        );
        const carMeets = mergeCarMeetJournal(merged.carMeets, value.carMeets);
        const before = merged.photoAssignments ?? [];
        const photoAssignments = mergePhotoAssignments(
          before,
          value.photoAssignments ?? [],
        );
        const withMeets =
          carMeets && carMeets !== merged.carMeets
            ? { ...merged, carMeets }
            : merged;
        return photoAssignments === before
          ? withMeets
          : { ...withMeets, photoAssignments };
      });
    },
    [onProgress, onSave],
  );
  const sync = useMemo(
    () =>
      createSaveSync<SaveV1>({
        // the reply carries the server's XP and title, which replace ours,
        // unless we've switched to another account while it was in flight
        put: (value, unloading) => {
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
            ?.storeSave(value, false, unloading)
            .then((r) => {
              if (r.ok) accept(r.value, sent, value, r.progressRev);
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
        const loaded = {
          ...cloud.value,
          hobbyCoins: cloud.value.hobbyCoins ?? 0,
        };
        confirmedHobbies.current = new Set(loaded.progression.hobbies);
        confirmed.current = loaded;
        onSave((current) => {
          const { save: next, dirty } = mergePlayerCloudSave(
            base,
            current,
            loaded,
            ["progression", "hobbyCoins"],
          );
          const withProgress = adoptCloudProgress
            ? next
            : { ...next, progression: current.progression };
          const wallet =
            sameSaveIdentity(current, loaded) && current.coins !== base.coins
              ? adoptHobbyPrizeState(
                  { ...withProgress, hobbyCoins: current.hobbyCoins ?? 0 },
                  { ...loaded, hobbyCoins: loaded.hobbyCoins },
                )
              : withProgress;
          const samePlayer = sameSaveIdentity(current, loaded);
          const localPantry =
            samePlayer &&
            ((current.garden.arrangedBouquet &&
              !loaded.garden.arrangedBouquet) ||
              missingCookingRuns(current.cooking, loaded.cooking) ||
              missingCraftRuns(current.crafts, loaded.crafts) ||
              missingPerfumeryRuns(current.perfumery, loaded.perfumery))
              ? mergeHobbyUpload(loaded, current, false)
              : null;
          const restored = localPantry
            ? {
                ...wallet,
                cooking: localPantry.cooking,
                crafts: localPantry.crafts,
                perfumery: localPantry.perfumery,
                pots: localPantry.pots,
                pottery: localPantry.pottery,
                farm: { ...wallet.farm, groceries: localPantry.farm.groceries },
                garden: {
                  ...wallet.garden,
                  produce: localPantry.garden.produce,
                },
              }
            : wallet;
          const merged = samePlayer
            ? mergeHobbyRecords(
                mergeHobbyRecords(restored, {
                  ...loaded,
                  perfumery: undefined,
                }),
                { ...current, perfumery: undefined },
              )
            : restored;
          if (dirty || merged !== withProgress) sync.push(merged);
          return merged;
        });
        if (adoptCloudProgress)
          onProgress(
            cloud.progressRev === undefined
              ? loaded.progression
              : { ...loaded.progression, rev: cloud.progressRev },
          );
        account.set({ cloudReady: true });
      } else timer = window.setTimeout(() => void load(), RETRY_MS);
    };
    let timer = window.setTimeout(() => void load(), 0);
    return () => {
      live = false;
      window.clearTimeout(timer);
    };
  }, [loadAs, onSave, onProgress, sync]);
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
      const needsPantry =
        !!confirmed.current &&
        ((current.garden.arrangedBouquet &&
          !confirmed.current.garden.arrangedBouquet) ||
          missingCookingRuns(current.cooking, confirmed.current.cooking) ||
          missingCraftRuns(current.crafts, confirmed.current.crafts) ||
          missingPerfumeryRuns(current.perfumery, confirmed.current.perfumery));
      // Retry the complete project and its furniture grant with the ordinary save.
      const synced = confirmed.current;
      const needsRestoration = Object.values(RESTORATION_PROJECTS).some(
        ({ key }) =>
          current[key]?.stage === "finished" &&
          synced?.[key]?.stage !== "finished",
      );
      if (
        needsRestoration ||
        needsPantry ||
        !confirmed.current ||
        mergeHobbyRecords(confirmed.current, current) !== confirmed.current ||
        mergeCarMeetJournal(confirmed.current.carMeets, current.carMeets) !==
          confirmed.current.carMeets ||
        photosBehind(confirmed.current, current) ||
        earnedHobbyMilestones(current).some(
          (milestone) => !confirmedHobbies.current.has(milestone.id),
        )
      ) {
        const owner = account.get();
        const sent = owner.me?.id;
        if (!sent || owner.busy || owner.me?.name !== current.name) return;
        void onlineSession()
          ?.storeSave(
            current,
            confirmed.current !== null && !needsPantry && !needsRestoration,
          )
          .then((r) => {
            if (r.ok) accept(r.value, sent, current, r.progressRev);
          })
          .catch(() => undefined);
      }
    }, RETRY_MS);
    return () => window.clearInterval(timer);
  }, [pushing, accept]);
  useEffect(() => {
    if (!pushing) return sync.cancel();
    const hide = () => sync.flush(true);
    window.addEventListener("pagehide", hide);
    return () => window.removeEventListener("pagehide", hide);
  }, [pushing, sync]);
}
