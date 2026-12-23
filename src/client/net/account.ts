// The client's account state and its sign-up, login and logout calls, with
// readable messages for each server error.
import type { Dispatch, SetStateAction } from "react";
import { generateGuestName, type SaveV1 } from "../../game/save.ts";
import type { Identity } from "../../net/identity.ts";
import { LADDERS } from "../../game/progression/progression.ts";
import { createStore } from "../rooms/shared/store.ts";
import { stillReady } from "../../net/client/saveSync.ts";
import { onlineSession } from "./session.ts";

/** Who you're playing as online: a guest, or a signed-in account. */
export const account = createStore<{
  me: Identity | null;
  cloudReady: boolean;
  busy: boolean;
  note: string;
}>({
  me: null,
  /** The account's save has loaded (or it's a brand-new account), so local
   * changes may go up. */
  cloudReady: false,
  busy: false,
  note: "",
});

const ERRORS: Record<string, string> = {
  "username-taken": "That name is taken. Try another.",
  "wrong-credentials": "That name and password don't match.",
  "invalid-credentials":
    "Names are 2 to 16 letters, numbers, spaces, - or _; passwords 8 or more characters.",
  network: "Can't reach the server right now.",
};

const say = (error: string) =>
  ERRORS[error] ?? "That didn't go through. Try again in a moment.";

/** Re-reads who we are. The same account (a room change) keeps its loaded
 * save; `cloudReady` forces it, for a brand-new account. */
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
 * account's save. Logging in loads the account's save instead.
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
  account.set({ busy: true, note: "" });
  // signed in already: the last changes go up before switching accounts
  if (account.get().cloudReady) await session.storeSave(save);
  const result = await session.signIn(kind, username, password);
  if (!result.ok) {
    account.set({ busy: false, note: say(result.error) });
    return;
  }
  const me = result.value;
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
    const { name, progression } = up.value;
    // XP that moved while the upload was in flight already carries a newer
    // server reply (a visit or score), so only an untouched total is replaced
    const untouched = (s: SaveV1) =>
      LADDERS.every((l) => s.progression.xp[l] === save.progression.xp[l]);
    onSave((s) => ({
      ...s,
      name,
      hobbyCoins: up.value.hobbyCoins ?? 0,
      progression: untouched(s)
        ? { ...s.progression, xp: progression.xp, title: progression.title }
        : s.progression,
    }));
  } else onSave((s) => ({ ...s, name: me.name, hobbyCoins: 0 }));
  const trimmed =
    up.ok &&
    LADDERS.some((l) => save.progression.xp[l] > up.value.progression.xp[l]);
  account.set({
    busy: false,
    note: !up.ok
      ? `Welcome, ${me.name}! Your progress will save on your next change.`
      : trimmed
        ? `Welcome, ${me.name}! Your progress is saved to your account; very high XP was trimmed to the starting limit.`
        : `Welcome, ${me.name}! Your progress is saved to your account.`,
  });
}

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
    const next = { ...(result?.ok ? result.value : current), name };
    delete next.hobbyCoins;
    return next;
  });
  account.set({ busy: false, note: "Logged out. Playing as a guest." });
}

/** A locally restored account journal may keep recording while disconnected.
 * Its scored prizes settle when that account's save reaches the server. */
export function accountHobby(
  save: Pick<SaveV1, "name" | "hobbyCoins">,
): boolean {
  const me = account.get().me;
  if (me?.isGuest) return false;
  return save.hobbyCoins !== undefined || (!!me && me.name === save.name);
}
