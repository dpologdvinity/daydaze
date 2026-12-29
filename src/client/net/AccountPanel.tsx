// The account form in the Friends panel: sign up, log in or out, and the
// signed-in state. The network calls are in `account.ts`.
import { useState, type Dispatch, type JSX, type SetStateAction } from "react";
import type { SaveV1 } from "../../game/save.ts";
import { account, signIn, signOut } from "./account.ts";

/** Sign up, log in or log out, inside the Friends panel.
 *
 * `save` and `onSave` are the player's local save and its React setter.
 * They go to `account.ts`: signing up uploads the guest save as the new
 * account's, logging in leaves the account's save to `cloudSave.ts` to
 * load, and logging out detaches a guest copy of the local save. Guests
 * (`me.isGuest`) see the form; Enter submits a login. The name field allows
 * 16 characters and the password 128, matching the server's limits. */
export function AccountPanel({
  save,
  onSave,
}: {
  save: SaveV1;
  onSave: Dispatch<SetStateAction<SaveV1>>;
}): JSX.Element {
  const { me, busy, note } = account.use();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const go = (kind: "signup" | "login") =>
    void signIn(kind, username.trim(), password, save, onSave).then(() =>
      setPassword(""),
    );
  return (
    <section className="account" aria-label="Account">
      <h3>Account</h3>
      {me && !me.isGuest ? (
        <>
          <p>Signed in as {me.name}. Your progress saves to your account.</p>
          <button
            type="button"
            disabled={busy}
            onClick={() => void signOut(save, onSave)}
          >
            Log out
          </button>
        </>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            go("login");
          }}
        >
          <p>
            Playing as a guest. Sign up to keep your progress on any device.
          </p>
          <label>
            Name
            <input
              value={username}
              autoComplete="username"
              maxLength={16}
              onChange={(e) => setUsername(e.target.value)}
            />
          </label>
          <label>
            Password
            <input
              type="password"
              value={password}
              autoComplete="current-password"
              maxLength={128}
              onChange={(e) => setPassword(e.target.value)}
            />
          </label>
          <div className="game-row">
            <button type="submit" disabled={busy}>
              Log in
            </button>
            <button type="button" disabled={busy} onClick={() => go("signup")}>
              Sign up
            </button>
          </div>
        </form>
      )}
      {note && <p role="status">{note}</p>}
    </section>
  );
}
