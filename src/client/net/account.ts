// The client's account state and its sign-up, login and logout calls, with
// readable messages for each server error. `AccountPanel.tsx` is the UI;
// `cloudSave.ts` loads and pushes the account's save; `progress.ts` reports
// earned progress. The server (via `OnlineSession`) owns XP and the title.
import type { Dispatch, SetStateAction } from "react";
import { generateGuestName, type SaveV1 } from "../../game/save.ts";
import type { Identity } from "../../net/identity.ts";
import { LADDERS } from "../../game/progression/progression.ts";
import { createStore } from "../rooms/shared/store.ts";
import { mergeCloudSave, stillReady } from "../../net/client/saveSync.ts";
import {
  confirmHobbyScores,
  mergeHobbyRecords,
  rebaseHobbyMaterials,
} from "../../game/progression/hobbyMilestones.ts";
import {
  adoptHobbyPrizeState,
  payHobbyMilestones,
  payMergedHobbyScores,
} from "../../game/progression/hobbyRewards.ts";
import {
  acceptProgressRevision,
  resetProgressRevision,
} from "./progressRevision.ts";
import { onlineSession } from "./session.ts";

/** Who you're playing as online: a guest, or a signed-in account.
 * `me` is the session's identity (null offline or before it starts);
 * `busy` disables the form during a call; `signupPending` marks a sign-up
 * whose guest save is still going up; `note` is the status line to show. */
export const account = createStore<{
  me: Identity | null;
  cloudReady: boolean;
  busy: boolean;
  signupPending: boolean;
  note: string;
}>({
  me: null,
  /** The account's save has loaded (or it's a brand-new account), so local
   * changes may go up. */
  cloudReady: false,
  busy: false,
  signupPending: false,
  note: "",
});

/** Readable text per server error code; anything else gets a generic line. */
const ERRORS: Record<string, string> = {
  "username-taken": "That name is taken. Try another.",
  "wrong-credentials": "That name and password don't match.",
  "invalid-credentials":
    "Names are 2 to 16 letters, numbers, spaces, - or _; passwords 8 or more characters.",
  network: "Can't reach the server right now.",
};

/** The player-facing message for a server error code. */
const say = (error: string) =>
  ERRORS[error] ?? "That didn't go through. Try again in a moment.";

/** Re-reads who we are from the session. The same account (a room change)
 * keeps its loaded save; passing `cloudReady` forces the flag instead (true
 * for a brand-new account, false to make a login reload the cloud save). */
export function refreshAccount(cloudReady?: boolean) {
  const me = onlineSession()?.identity() ?? null;
  const was = account.get();
  account.set({
    me,
    cloudReady: cloudReady ?? stillReady(was.me, was.cloudReady, me),
  });
}

/**
 * Signing up keeps the progress you made as a guest: it goes up as the new
 * account's save. Logging in loads the account's save instead (`cloudSave.ts`
 * does the load once `cloudReady` is false). While signed in, the latest local
 * save is pushed first so nothing is lost on a switch. Sets `account.note`
 * with the result; does nothing offline.
 */
export async function signIn(
  kind: "signup" | "login",
  username: string,
  password: string,
  save: SaveV1,
  onSave: Dispatch<SetStateAction<SaveV1>>,
): Promise<void> {
  const session = onlineSession();
  if (!session) return;
  account.set({ busy: true, signupPending: kind === "signup", note: "" });
  // signed in already: the last changes go up before switching accounts
  if (account.get().cloudReady) {
    const pushed = await session.storeSave(save);
    if (!pushed.ok) {
      account.set({
        busy: false,
        signupPending: false,
        note: "Your latest changes didn't save. Try again in a moment.",
      });
      return;
    }
  }
  const result = await session.signIn(kind, username, password);
  if (!result.ok) {
    account.set({ busy: false, signupPending: false, note: say(result.error) });
    if (kind === "signup") onSave((current) => payHobbyMilestones(current));
    return;
  }
  const me = result.value;
  resetProgressRevision(me.id);
  if (kind === "login") {
    // useCloudSave loads the account's save before anything goes up
    refreshAccount(false);
    account.set({ busy: false, note: `Welcome back, ${me.name}.` });
    return;
  }
  // a brand-new account has nothing to lose: the guest's progress goes up
  refreshAccount(true);
  // local is the truth, but the server owns XP and the title: it imports the
  // guest's (capped) and replies with what the account now has
  const up = await session.storeSave({ ...save, name: me.name });
  if (up.ok) {
    const fresh = acceptProgressRevision(me.id, up.progressRev);
    onSave((current) => {
      const adopted = adoptSignupSave(save, current, up.value);
      return fresh ? adopted : { ...adopted, progression: current.progression };
    });
  } else onSave((s) => ({ ...s, name: me.name, hobbyCoins: 0 }));
  const trimmed =
    up.ok &&
    LADDERS.some((l) => save.progression.xp[l] > up.value.progression.xp[l]);
  account.set({
    busy: false,
    signupPending: false,
    note: !up.ok
      ? `Welcome, ${me.name}! Your progress will save on your next change.`
      : trimmed
        ? `Welcome, ${me.name}! Your progress is saved to your account; very high XP was trimmed to the starting limit.`
        : `Welcome, ${me.name}! Your progress is saved to your account.`,
  });
}

/** Applies the server's reply to the first upload of a new account without
 * losing edits made while it was in flight: `uploaded` is what was sent,
 * `current` the live save now, `accepted` the server's copy. The server's XP
 * and title win only if the player earned no XP since the upload. */
export function adoptSignupSave(
  uploaded: SaveV1,
  current: SaveV1,
  accepted: SaveV1,
): SaveV1 {
  const untouched = LADDERS.every(
    (ladder) =>
      current.progression.xp[ladder] === uploaded.progression.xp[ladder],
  );
  return {
    ...mergeHobbyRecords(
      adoptHobbyPrizeState(
        { ...current, hobbyCoins: 0 },
        { ...accepted, hobbyCoins: accepted.hobbyCoins ?? 0 },
      ),
      accepted,
    ),
    name: accepted.name,
    progression: untouched
      ? {
          ...current.progression,
          xp: accepted.progression.xp,
          title: accepted.progression.title,
        }
      : current.progression,
  };
}

/** Builds the guest save for after a log-out: `uploaded` is the last save
 * sent to the account, `current` the live one, `accepted` what the server
 * stored. It keeps edits made while that upload was pending, takes the higher
 * XP per ladder, and drops the account's hobby wallet (`hobbyCoins`) so the
 * guest copy settles hobby prizes locally. Accepted account prizes are
 * already included; later completions settle locally. */
export function detachGuestSave(
  uploaded: SaveV1,
  current: SaveV1,
  accepted: SaveV1,
  name: string,
  now: number,
): SaveV1 {
  const { save: merged } = mergeCloudSave(uploaded, current, accepted, [
    "progression",
    "hobbyCoins",
  ]);
  const wallet =
    current.coins !== uploaded.coins && accepted.hobbyCoins !== undefined
      ? adoptHobbyPrizeState(
          { ...merged, hobbyCoins: current.hobbyCoins ?? 0 },
          { ...accepted, hobbyCoins: accepted.hobbyCoins },
        )
      : merged;
  const progression = mergeCloudSave(
    uploaded.progression,
    current.progression,
    accepted.progression,
    ["xp", "hobbies"],
  ).save;
  const xp = { ...progression.xp };
  for (const ladder of LADDERS)
    xp[ladder] = Math.max(
      current.progression.xp[ladder],
      accepted.progression.xp[ladder],
    );
  const base = { ...accepted, name };
  delete base.hobbyCoins;
  const materials = rebaseHobbyMaterials(uploaded, current, accepted);
  const reconciled = {
    ...wallet,
    cooking: materials.cooking,
    crafts: materials.crafts,
    pots: materials.pots,
    pottery: materials.pottery,
    farm: { ...wallet.farm, groceries: materials.farm.groceries },
    garden: { ...wallet.garden, produce: materials.garden.produce },
  };
  const next = {
    ...mergeHobbyRecords(reconciled, accepted),
    name,
    progression: { ...progression, xp },
  };
  delete next.hobbyCoins;
  return confirmHobbyScores(
    payMergedHobbyScores(base, payHobbyMilestones(next), now),
  );
}

/** Logs out: pushes the last changes first (and stops with a note if that
 * fails, so nothing is lost), then becomes a new guest whose local save is
 * detached from the account. */
export async function signOut(
  save: SaveV1,
  onSave: Dispatch<SetStateAction<SaveV1>>,
): Promise<void> {
  const session = onlineSession();
  if (!session) return;
  account.set({ busy: true, note: "" });
  const result = account.get().cloudReady
    ? await session.storeSave(save)
    : null;
  if (result && !result.ok) {
    account.set({
      busy: false,
      note: "Your latest changes didn't save. Try logging out again in a moment.",
    });
    return;
  }
  await session.signOut();
  resetProgressRevision(null);
  refreshAccount();
  const guest = account.get().me;
  if (guest && !guest.isGuest) {
    account.set({
      busy: false,
      note: "Couldn't log out. Try again in a moment.",
    });
    return;
  }
  // A new guest identity keeps this local copy, independently of the account
  // that was just saved. Logging into the old account pulls its own copy.
  const name = guest?.name ?? generateGuestName(Math.random);
  onSave((current) => {
    if (result?.ok)
      return detachGuestSave(save, current, result.value, name, Date.now());
    const next = { ...current, name };
    delete next.hobbyCoins;
    return payHobbyMilestones(next);
  });
  account.set({ busy: false, note: "Logged out. Playing as a guest." });
}

/** True when hobby scores belong to an account journal: the save carries a
 * hobby wallet, or you are signed in as the save's own name. Such a journal
 * may keep recording while disconnected; its scored prizes settle when that
 * account's save reaches the server. */
export function accountHobby(
  save: Pick<SaveV1, "name" | "hobbyCoins">,
): boolean {
  const me = account.get().me;
  return (
    save.hobbyCoins !== undefined ||
    (!!me && !me.isGuest && me.name === save.name)
  );
}
