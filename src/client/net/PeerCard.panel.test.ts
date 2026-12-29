// Component tests for PeerCard: stale async action guards and reactive
// fightPosition.venue subscription (runs online in a child process).
import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import { createElement } from "react";
import { installDom } from "../test-dom.ts";
import {
  IN_ONLINE_CHILD,
  pretendOnline,
  runOnlineChild,
} from "./online.harness.test.ts";

runOnlineChild(import.meta.url);

if (IN_ONLINE_CHILD) {
  pretendOnline();
  const { onlineSession } = await import("./session.ts");
  const { peerCard } = await import("./peerCard.ts");
  const { fightPosition } = await import("../fight/state.ts");
  const session = onlineSession();
  assert.ok(session);

  describe("PeerCard", () => {
    let restoreDom: () => void;
    let render: typeof import("@testing-library/react").render;
    let screen: typeof import("@testing-library/react").screen;
    let fireEvent: typeof import("@testing-library/react").fireEvent;
    let act: typeof import("@testing-library/react").act;
    let cleanup: typeof import("@testing-library/react").cleanup;
    let PeerCard: typeof import("./PeerCard.tsx").PeerCard;

    before(async () => {
      await import("../../../scripts/register-tsx.mjs");
      // Import PeerCard before installDom() so world/cold.ts skips its
      // Vite-only `import.meta.env.DEV` window debug block under Node.
      ({ PeerCard } = await import("./PeerCard.tsx"));
      restoreDom = installDom();
      const rtl = await import("@testing-library/react");
      render = rtl.render;
      screen = rtl.screen;
      fireEvent = rtl.fireEvent;
      act = rtl.act;
      cleanup = rtl.cleanup;
    });

    after(() => {
      cleanup();
      restoreDom();
    });

    test("does not show a late block note on a different player's card", async () => {
      let resolveBlock!: (ok: boolean) => void;
      Object.assign(session, {
        friends: async () => ({
          ok: true,
          value: { friends: [], incoming: [], sent: [] },
        }),
        block: () =>
          new Promise<boolean>((r) => {
            resolveBlock = r;
          }),
        remotePlayers: new Map(),
        room: () => ({ roomId: "city", copy: 1 }),
        identity: () => ({
          id: "me",
          name: "Me",
          isGuest: false,
          isAdmin: false,
        }),
      });

      peerCard.set({ open: { id: "a", name: "Alice" }, mutes: [] });
      render(createElement(PeerCard));

      fireEvent.click(screen.getByRole("button", { name: "Block" }));
      fireEvent.click(screen.getByRole("button", { name: "Yes, block" }));

      // Switch to player B before Alice's block call resolves.
      await act(async () => {
        peerCard.set({ open: { id: "b", name: "Bob" } });
      });
      await act(async () => {
        resolveBlock(true);
      });

      assert.equal(screen.getByRole("status").textContent, "");
      cleanup();
    });

    test("reactively shows and hides the fight button when fightPosition.venue changes", async () => {
      fightPosition.venue = "city";
      peerCard.set({ open: { id: "a", name: "Alice" }, mutes: [] });
      render(createElement(PeerCard));
      assert.equal(
        screen.queryByRole("button", { name: "Challenge to a fight" }),
        null,
      );

      await act(async () => {
        fightPosition.venue = "boxing-gym";
      });
      assert.ok(screen.getByRole("button", { name: "Challenge to a fight" }));

      await act(async () => {
        fightPosition.venue = "city";
      });
      assert.equal(
        screen.queryByRole("button", { name: "Challenge to a fight" }),
        null,
      );
      cleanup();
    });

    test("ignores a late block result after closing and reopening the same player's card", async () => {
      let resolveBlock!: (ok: boolean) => void;
      Object.assign(session, {
        block: () =>
          new Promise<boolean>((r) => {
            resolveBlock = r;
          }),
      });

      peerCard.set({ open: { id: "a", name: "Alice" }, mutes: [] });
      render(createElement(PeerCard));

      fireEvent.click(screen.getByRole("button", { name: "Block" }));
      fireEvent.click(screen.getByRole("button", { name: "Yes, block" }));

      await act(async () => {
        peerCard.set({ open: null });
      });
      await act(async () => {
        peerCard.set({ open: { id: "a", name: "Alice" } });
      });
      await act(async () => {
        resolveBlock(true);
      });

      assert.equal(screen.getByRole("status").textContent, "");
      cleanup();
    });
  });
}
