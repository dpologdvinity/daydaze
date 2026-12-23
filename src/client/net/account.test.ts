// Account-owned hobby receipts remain pending through a transport guest session.
import assert from "node:assert/strict";
import test from "node:test";
import { account, accountHobby, signIn, signOut } from "./account.ts";
import { createDefaultSave } from "../../game/save.ts";

test("account ownership survives disconnection and ends when the guest copy is detached", async () => {
  const before = account.get();
  const save = createDefaultSave("Player");
  try {
    account.set({ me: null });
    assert.equal(accountHobby(save), false);
    assert.equal(accountHobby({ ...save, hobbyCoins: 0 }), true);
    account.set({
      me: { id: "player", name: "Player", isGuest: false, isAdmin: false },
    });
    assert.equal(accountHobby(save), true);
    assert.equal(accountHobby({ ...save, name: "Other" }), false);
    account.set({
      me: { id: "guest", name: "Guest", isGuest: true, isAdmin: false },
    });
    assert.equal(accountHobby({ ...save, hobbyCoins: 0 }), true);
    assert.equal(accountHobby({ ...save, name: "Guest" }), false);
    const onSave = () =>
      assert.fail("Offline account commands must not change the save");
    await signIn("login", "Player", "password", save, onSave);
    await signOut(save, onSave);
  } finally {
    account.set(before);
  }
});
