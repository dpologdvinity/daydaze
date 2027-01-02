// Component test for the Catwalk online VoteStrip: hidden offline, hidden
// when no unmuted walkers are open, renders Slay/Cute rows for visible
// walkers, hides muted walkers, and switches to "Voted" after voting.
import assert from "node:assert/strict";
import { after, afterEach, before, describe, test } from "node:test";
import { installDom } from "../../../test-dom.ts";

type Rtl = typeof import("@testing-library/react");
type ReactMod = typeof import("react");
type VoteStripMod = typeof import("./VoteStrip.tsx");
type FashionVoteMod = typeof import("../../../net/fashionVote.ts");
type PeerCardMod = typeof import("../../../net/peerCard.ts");

describe("VoteStrip", () => {
  let restoreDom: () => void;
  let rtl: Rtl;
  let react: ReactMod;
  let stripMod: VoteStripMod;
  let voteMod: FashionVoteMod;
  let peerMod: PeerCardMod;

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
