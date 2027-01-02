// Component tests for the Catwalk online VoteStrip: hidden offline, hidden
// when no unmuted walkers are open, renders Slay/Cute rows for visible
// walkers, hides muted walkers, handles clicks, and shows "Voted".
import assert from "node:assert/strict";
import { after, afterEach, before, describe, test } from "node:test";
import {
  IN_ONLINE_CHILD,
  pretendOnline,
  runOnlineChild,
} from "../../../net/online.harness.test.ts";
import { installDom } from "../../../test-dom.ts";

runOnlineChild(import.meta.url);

if (IN_ONLINE_CHILD) {
  pretendOnline();
  const restoreDom = installDom();
  const react = await import("react");
  const rtl = await import("@testing-library/react");
  const stripMod = await import("./VoteStrip.tsx");
  const voteMod = await import("../../../net/fashionVote.ts");
  const peerMod = await import("../../../net/peerCard.ts");

  describe("VoteStrip online", () => {
    after(() => {
      voteMod.fashionVotes.set({ walks: [] });
      peerMod.peerCard.set({ open: null, mutes: [] });
      restoreDom();
    });

    afterEach(() => {
      rtl.cleanup();
      voteMod.fashionVotes.set({ walks: [] });
      peerMod.peerCard.set({ open: null, mutes: [] });
    });

    test("renders nothing when no open unmuted walkers exist", () => {
      const view = rtl.render(react.createElement(stripMod.VoteStrip));
      assert.equal(view.container.innerHTML, "");
    });

    test("renders unmuted walkers, filters muted ones, clicks Slay/Cute, and shows Voted", () => {
      peerMod.peerCard.set({ open: null, mutes: ["muted-id"] });
      voteMod.fashionVotes.set({
        walks: [
          {
            id: "nova",
            name: "Nova",
            walk: 1,
            voted: false,
            openedAt: Date.now(),
          },
          {
            id: "kai",
            name: "Kai",
            walk: 2,
            voted: false,
            openedAt: Date.now(),
          },
          {
            id: "muted-id",
            name: "Quiet",
            walk: 3,
            voted: false,
            openedAt: Date.now(),
          },
          {
            id: "done",
            name: "Maya",
            walk: 4,
            voted: true,
            openedAt: Date.now(),
          },
        ],
      });
      const view = rtl.render(react.createElement(stripMod.VoteStrip));
      const group = view.getByRole("group", { name: "Rate the fit" });
      assert.ok(group);
      assert.ok(view.getByText("Nova is walking"));
      assert.ok(view.getByText("Kai is walking"));
      assert.ok(view.getByText("Maya is walking"));
      assert.ok(view.getByText("Voted"));
      assert.equal(view.queryByText("Quiet is walking"), null);

      const slayBtns = view.getAllByRole("button", { name: "Slay" });
      const cuteBtns = view.getAllByRole("button", { name: "Cute" });
      assert.equal(slayBtns.length, 2);
      assert.equal(cuteBtns.length, 2);
      rtl.fireEvent.click(slayBtns[0] ?? group);
      rtl.fireEvent.click(cuteBtns[1] ?? group);
    });
  });
} else {
  describe("VoteStrip offline", () => {
    let restoreDom: () => void;
    let rtl: typeof import("@testing-library/react");
    let react: typeof import("react");
    let stripMod: typeof import("./VoteStrip.tsx");
    let voteMod: typeof import("../../../net/fashionVote.ts");
    let peerMod: typeof import("../../../net/peerCard.ts");

    before(async () => {
      restoreDom = installDom();
      react = await import("react");
      rtl = await import("@testing-library/react");
      stripMod = await import("./VoteStrip.tsx");
      voteMod = await import("../../../net/fashionVote.ts");
      peerMod = await import("../../../net/peerCard.ts");
    });

    after(() => {
      voteMod.fashionVotes.set({ walks: [] });
      peerMod.peerCard.set({ open: null, mutes: [] });
      restoreDom();
    });

    afterEach(() => {
      rtl.cleanup();
      voteMod.fashionVotes.set({ walks: [] });
      peerMod.peerCard.set({ open: null, mutes: [] });
    });

    test("renders nothing when offline", () => {
      voteMod.fashionVotes.set({
        walks: [
          {
            id: "nova",
            name: "Nova",
            walk: 1,
            voted: false,
            openedAt: Date.now(),
          },
        ],
      });
      const view = rtl.render(react.createElement(stripMod.VoteStrip));
      assert.equal(view.container.innerHTML, "");
    });
  });
}
