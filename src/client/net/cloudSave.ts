// The hook that syncs a signed-in player's save with their account: pull on
// start, then push changes after a short delay.
import { useCallback, useEffect, useMemo, useRef } from "react";
import {
  earnedHobbyMilestones,
  earnedHobbyScores,
  mergeHobbyRecords,
  mergeHobbyUpload,
} from "../../game/progression/hobbyMilestones.ts";
import { missingCraftRuns } from "../../game/crafting.ts";
import { missingCookingRuns } from "../../game/cooking.ts";
import { adoptHobbyPrizeState } from "../../game/progression/hobbyRewards.ts";
import { prizeDesk } from "../ui/prizeDesk.ts";
import { notifyScoreLanded } from "../ui/weeklyBoardStore.ts";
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
  const accept = useCallback(
    (value: SaveV1, sent: string | undefined, uploaded: SaveV1) => {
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
      confirmed.current = value;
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
      onProgress(value.progression);
      onSave((current) => {
        if (current.name !== value.name) return current;
        // When the server accepted or refused material-bearing receipts, adopt
        // the journal and inventory as a unit if no newer local edit touched it.
        const changed =
          missingCookingRuns(uploaded.cooking, value.cooking) ||
          missingCookingRuns(value.cooking, uploaded.cooking) ||
          missingCraftRuns(uploaded.crafts, value.crafts) ||
          missingCraftRuns(value.crafts, uploaded.crafts);
        const untouched =
          current.cooking === uploaded.cooking &&
          current.crafts === uploaded.crafts &&
          current.pots === uploaded.pots &&
          current.farm.groceries === uploaded.farm.groceries &&
          current.garden.produce === uploaded.garden.produce;
        const base =
          changed && untouched
            ? {
                ...current,
                cooking: value.cooking,
                crafts: value.crafts,
                pots: value.pots,
                pottery: value.pottery,
                farm: { ...current.farm, groceries: value.farm.groceries },
                garden: { ...current.garden, produce: value.garden.produce },
              }
            : current;
        return mergeHobbyRecords(
          value.hobbyCoins === undefined
            ? base
            : adoptHobbyPrizeState(base, {
                ...value,
                hobbyCoins: value.hobbyCoins,
              }),
          value,
        );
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
              if (r.ok) accept(r.value, sent, value);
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
        confirmedHobbies.current = new Set(cloud.value.progression.hobbies);
        confirmed.current = cloud.value;
        onSave((current) => {
          const { save: next, dirty } = mergeCloudSave(
            base,
            current,
            cloud.value,
            ["progression"],
          );
          const samePlayer = current.name === cloud.value.name;
          const localPantry =
            samePlayer &&
            (missingCookingRuns(current.cooking, cloud.value.cooking) ||
              missingCraftRuns(current.crafts, cloud.value.crafts))
              ? mergeHobbyUpload(cloud.value, current, false)
              : null;
          const wallet =
            samePlayer &&
            current.coins !== base.coins &&
            cloud.value.hobbyCoins !== undefined
              ? adoptHobbyPrizeState(
                  { ...next, hobbyCoins: current.hobbyCoins ?? 0 },
                  { ...cloud.value, hobbyCoins: cloud.value.hobbyCoins },
                )
              : next;
          const restored = localPantry
            ? {
                ...wallet,
                cooking: localPantry.cooking,
                crafts: localPantry.crafts,
                pots: localPantry.pots,
                pottery: localPantry.pottery,
                farm: { ...next.farm, groceries: localPantry.farm.groceries },
                garden: { ...next.garden, produce: localPantry.garden.produce },
              }
            : wallet;
          const merged = samePlayer
            ? mergeHobbyRecords(
                mergeHobbyRecords(restored, cloud.value),
                current,
              )
            : restored;
          if (dirty || merged !== next) sync.push(merged);
          return merged;
        });
        onProgress(cloud.value.progression);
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
        (missingCookingRuns(current.cooking, confirmed.current.cooking) ||
          missingCraftRuns(current.crafts, confirmed.current.crafts));
      if (
        needsPantry ||
        !confirmed.current ||
        mergeHobbyRecords(confirmed.current, current) !== confirmed.current ||
        earnedHobbyMilestones(current).some(
          (milestone) => !confirmedHobbies.current.has(milestone.id),
        )
      ) {
        const owner = account.get();
        const sent = owner.me?.id;
        if (!sent || owner.busy || owner.me?.name !== current.name) return;
        void onlineSession()
          ?.storeSave(current, confirmed.current !== null && !needsPantry)
          .then((r) => {
            if (r.ok) accept(r.value, sent, current);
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
