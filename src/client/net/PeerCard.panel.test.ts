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
  const { setWalkInVenue } = await import("../city/here.ts");
  const { WALK_INS } = await import("../../game/city/buildings/walkIns.ts");
  const session = onlineSession();
  assert.ok(session);
  const karaokeWalkIn = WALK_INS.find((w) => w.venue === "karaoke");
  const gymWalkIn = WALK_INS.find((w) => w.venue === "boxing-gym");
  assert.ok(karaokeWalkIn && gymWalkIn);
  const [kx, kz] = karaokeWalkIn.aperture.center;
  const [knx, knz] = karaokeWalkIn.aperture.normal;
  const karaokeInside = { x: kx - knx * 2, z: kz - knz * 2 };
  const karaokeOutside = { x: kx + knx * 2, z: kz + knz * 2 };
  const [gx, gz] = gymWalkIn.aperture.center;
  const [gnx, gnz] = gymWalkIn.aperture.normal;
  const gymInside = { x: gx - gnx * 2, z: gz - gnz * 2 };
  const gymOutside = { x: gx + gnx * 2, z: gz + gnz * 2 };

  describe("PeerCard", () => {
    let restoreDom: () => void;
    let render: typeof import("@testing-library/react").render;
    let screen: typeof import("@testing-library/react").screen;
    let fireEvent: typeof import("@testing-library/react").fireEvent;
    let act: typeof import("@testing-library/react").act;
    let cleanup: typeof import("@testing-library/react").cleanup;
    let PeerCard: typeof import("./PeerCard.tsx").PeerCard;
    let duet: typeof import("./karaokeDuet.ts");

    before(async () => {
      // A computed URL has no .d.ts to resolve, unlike a literal specifier.
      await import(
        new URL("../../../scripts/register-tsx.mjs", import.meta.url).href
      );
      // Import PeerCard before installDom() so world/cold.ts skips its
      // Vite-only `import.meta.env.DEV` window debug block under Node.
      ({ PeerCard } = await import("./PeerCard.tsx"));
      duet = await import("./karaokeDuet.ts");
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

    /** Replaces the session's server calls and friends list for one test. */
    function stub(over: Record<string, unknown>, friendsList = {}): void {
      assert.ok(session);
      Object.assign(session, {
        friends: async () => ({
          ok: true,
          value: { friends: [], incoming: [], sent: [], ...friendsList },
        }),
        remotePlayers: new Map(),
        room: () => ({ roomId: "city", copy: 1 }),
        identity: () => ({
          id: "me",
          name: "Me",
          isGuest: false,
          isAdmin: true,
        }),
        ...over,
      });
    }
    const open = (id = "a", name = "Alice") =>
      peerCard.set({ open: { id, name }, mutes: [] });
    const note = () => screen.getByRole("status").textContent;

    test("shows the outcome of block, report and ban on the same card", async () => {
      const answers = { block: true, report: true, ban: true };
      stub({
        block: async () => answers.block,
        report: async () => answers.report,
        ban: async () => answers.ban,
      });
      open();
      render(createElement(PeerCard));

      fireEvent.click(screen.getByRole("button", { name: "Block" }));
      fireEvent.click(screen.getByRole("button", { name: "Yes, block" }));
      await screen.findByText("You blocked Alice. You won't see each other.");

      fireEvent.click(screen.getByRole("button", { name: "Report" }));
      fireEvent.click(screen.getByRole("button", { name: "Spam" }));
      await screen.findByText("Thanks for telling us. A moderator will look.");

      fireEvent.click(screen.getByRole("button", { name: "Ban (admin)" }));
      fireEvent.click(screen.getByRole("button", { name: "Ban: Spam" }));
      await screen.findByText("Alice is banned and signed out.");

      answers.block = false;
      answers.report = false;
      answers.ban = false;
      // each refusal follows a note with different text, so it must be new
      fireEvent.click(screen.getByRole("button", { name: "Report" }));
      fireEvent.click(screen.getByRole("button", { name: "Spam" }));
      await screen.findByText("That didn't go through. Try again in a moment.");
      fireEvent.click(screen.getByRole("button", { name: "Ban (admin)" }));
      fireEvent.click(screen.getByRole("button", { name: "Ban: Spam" }));
      await screen.findByText("The ban didn't go through.");
      fireEvent.click(screen.getByRole("button", { name: "Block" }));
      fireEvent.click(screen.getByRole("button", { name: "Yes, block" }));
      await screen.findByText("That didn't go through. Try again in a moment.");
      cleanup();
    });

    test("ignores late report and ban results after switching cards", async () => {
      const late: Record<string, (ok: boolean) => void> = {};
      const later = (k: string) =>
        new Promise<boolean>((r) => {
          late[k] = r;
        });
      stub({ report: () => later("report"), ban: () => later("ban") });
      open();
      render(createElement(PeerCard));

      fireEvent.click(screen.getByRole("button", { name: "Report" }));
      fireEvent.click(screen.getByRole("button", { name: "Spam" }));
      fireEvent.click(screen.getByRole("button", { name: "Ban (admin)" }));
      fireEvent.click(screen.getByRole("button", { name: "Ban: Spam" }));
      await act(async () => {
        open("b", "Bob");
      });
      await act(async () => {
        late.report?.(true);
        late.ban?.(true);
      });
      assert.equal(note(), "");
      cleanup();
    });

    test("friend and unfriend report refusals and rejections only on the current card", async () => {
      const calls: string[] = [];
      let friendResult: () => Promise<boolean> = async () => false;
      stub({
        friend: () => friendResult(),
        unfriend: async (id: string) => {
          calls.push(id);
        },
      });
      open();
      render(createElement(PeerCard));

      fireEvent.click(screen.getByRole("button", { name: "Add friend" }));
      await screen.findByText("That didn't go through. Try again in a moment.");

      // a rejected call shows the same note
      friendResult = () => Promise.reject(new Error("offline"));
      await act(async () => {
        open("c", "Cy");
      });
      assert.equal(note(), "");
      fireEvent.click(screen.getByRole("button", { name: "Add friend" }));
      await screen.findByText("That didn't go through. Try again in a moment.");

      // a late refusal for a card that has since changed shows nothing
      let lateFriend!: (ok: boolean) => void;
      friendResult = () =>
        new Promise<boolean>((r) => {
          lateFriend = r;
        });
      await act(async () => {
        open("d", "Di");
      });
      fireEvent.click(screen.getByRole("button", { name: "Add friend" }));
      await act(async () => {
        open("e", "Ed");
      });
      await act(async () => {
        lateFriend(false);
      });
      assert.equal(note(), "");

      // a rejection that lands after the card changed is dropped too
      let lateReject!: (e: Error) => void;
      friendResult = () =>
        new Promise<boolean>((_, rej) => {
          lateReject = rej;
        });
      fireEvent.click(screen.getByRole("button", { name: "Add friend" }));
      await act(async () => {
        open("f", "Flo");
      });
      await act(async () => {
        lateReject(new Error("late"));
      });
      assert.equal(note(), "");

      stub(
        { unfriend: async (id: string) => void calls.push(id) },
        { friends: [{ id: "g", name: "Gus", room: null }] },
      );
      await act(async () => {
        open("g", "Gus");
        await (await import("./friends.ts")).refreshFriends();
      });
      fireEvent.click(screen.getByRole("button", { name: "Unfriend" }));
      await act(async () => {});
      assert.deepEqual(calls, ["g"]);
      cleanup();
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
      setWalkInVenue("boxing-gym");
      stub({
        remotePlayers: new Map([["a", { name: "Alice", next: gymInside }]]),
      });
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
      // the plain reader sees the same venue the hook does
      assert.equal(fightPosition.venue, "boxing-gym");
      fireEvent.click(
        screen.getByRole("button", { name: "Challenge to a fight" }),
      );
      assert.equal(peerCard.get().open, null);

      // peer outside the boxing gym hides the fight button
      stub({
        remotePlayers: new Map([["a", { name: "Alice", next: gymOutside }]]),
      });
      await act(async () => {
        peerCard.set({ open: { id: "a", name: "Alice" }, mutes: [] });
      });
      assert.equal(
        screen.queryByRole("button", { name: "Challenge to a fight" }),
        null,
      );

      await act(async () => {
        fightPosition.venue = "city";
        setWalkInVenue(null);
      });
      assert.equal(
        screen.queryByRole("button", { name: "Challenge to a fight" }),
        null,
      );
      cleanup();
    });

    test("shows duet in walk-in Karaoke Loft only when both players are inside, and hides city ride", async () => {
      const friendList = { friends: [{ id: "a", name: "Alice", room: null }] };
      setWalkInVenue("karaoke");
      stub(
        {
          room: () => ({ roomId: "city", copy: 1 }),
          remotePlayers: new Map([
            ["a", { name: "Alice", next: karaokeInside }],
          ]),
        },
        friendList,
      );
      await act(async () => {
        open("a", "Alice");
        await (await import("./friends.ts")).refreshFriends();
      });
      render(createElement(PeerCard));
      assert.ok(screen.getByRole("button", { name: "Sing a duet" }));
      assert.equal(
        screen.queryByRole("button", { name: "Offer a ride" }),
        null,
      );

      // peer on sidewalk outside Karaoke Loft cannot be invited to duet
      stub(
        {
          room: () => ({ roomId: "city", copy: 1 }),
          remotePlayers: new Map([
            ["a", { name: "Alice", next: karaokeOutside }],
          ]),
        },
        friendList,
      );
      await act(async () => {
        open("a", "Alice");
      });
      assert.equal(screen.queryByRole("button", { name: "Sing a duet" }), null);

      // local player leaves to the city street: duet hides, ride returns
      await act(async () => {
        setWalkInVenue(null);
      });
      assert.equal(screen.queryByRole("button", { name: "Sing a duet" }), null);
      assert.ok(screen.getByRole("button", { name: "Offer a ride" }));

      // standalone karaoke room still offers duet without city coords
      stub(
        {
          room: () => ({ roomId: "karaoke", copy: 1 }),
          remotePlayers: new Map([["a", { name: "Alice" }]]),
        },
        friendList,
      );
      await act(async () => {
        open("a", "Alice");
      });
      assert.ok(screen.getByRole("button", { name: "Sing a duet" }));
      cleanup();
    });

    test("friends in the Speedway can issue either race invitation", async () => {
      const { parseRaceMessage } =
        await import("../../game/speedway/friendRace.ts");
      const { raceFriend } = await import("./raceFriend.ts");
      const sent: string[] = [];
      setWalkInVenue(null);
      stub(
        {
          room: () => ({ roomId: "speedway", copy: 1 }),
          remotePlayers: new Map([["a", { name: "Alice" }]]),
          sendGame: (_id: string, data: string) => {
            sent.push(data);
            return true;
          },
        },
        { friends: [{ id: "a", name: "Alice", room: null }] },
      );
      try {
        open();
        render(createElement(PeerCard));
        await screen.findByRole("button", { name: "Race on the Neon Oval" });
        fireEvent.click(
          screen.getByRole("button", { name: "Race on the Neon Oval" }),
        );
        assert.equal(peerCard.get().open, null);
        await act(async () => open());
        fireEvent.click(
          screen.getByRole("button", { name: "Race on the Boardwalk Loop" }),
        );
        assert.equal(peerCard.get().open, null);
        assert.deepEqual(sent.map(parseRaceMessage), [
          { k: "race-ask", track: "neon-oval" },
          { k: "race-ask", track: "boardwalk-loop" },
        ]);
      } finally {
        raceFriend.set({ asked: null });
        cleanup();
      }
    });

    test("an open card updates as the peer enters, leaves, or disappears from the Loft", async () => {
      const remotePlayers = new Map([
        ["a", { name: "Alice", next: karaokeOutside }],
      ]);
      const handlers = new Map<string, (payload: never) => void>();
      const originalOn = session.on;
      const sent: string[] = [];
      setWalkInVenue("karaoke");
      stub({
        remotePlayers,
        on: (event: string, handler: (payload: never) => void) => {
          handlers.set(event, handler);
          return () => handlers.delete(event);
        },
        sendGame: (_id: string, data: string) => {
          sent.push(data);
          return true;
        },
      });
      const emit = (event: string, payload: unknown) => {
        const handler = handlers.get(event);
        assert.ok(handler);
        Reflect.apply(handler, undefined, [payload]);
      };
      try {
        open();
        render(createElement(PeerCard));
        // Wait for the initial friends refresh before testing network updates.
        await act(async () => {});
        const button = () =>
          screen.queryByRole("button", { name: "Sing a duet" });
        assert.ok(!button());
        await act(async () => {
          remotePlayers.set("a", { name: "Alice", next: karaokeInside });
          emit("delta", { id: "other" });
        });
        assert.ok(!button());
        await act(async () => emit("delta", { id: "a" }));
        assert.ok(button());
        await act(async () => emit("leave", "other"));
        assert.ok(button());
        await act(async () => {
          remotePlayers.delete("a");
          emit("leave", "a");
        });
        assert.ok(!button());
        await act(async () => {
          remotePlayers.set("a", { name: "Alice", next: karaokeInside });
          emit("snapshot", { roomId: "city", copy: 1 });
        });
        await act(async () => {
          fireEvent.click(screen.getByRole("button", { name: "Sing a duet" }));
        });
        assert.equal(duet.duetAsk.get().asked?.id, "a");
        assert.equal(sent.length, 1);
        assert.equal(peerCard.get().open, null);
        assert.equal(handlers.size, 0);
      } finally {
        cleanup();
        Object.assign(session, { on: originalOn });
        duet.duetAsk.set({ asked: null });
        setWalkInVenue(null);
      }
    });

    test("the adult-only paired emote requires the peer to share Green Haze", async () => {
      const { setActiveTier } = await import("../../game/core/age.ts");
      setActiveTier("adult");
      setWalkInVenue("green-haze");
      stub({
        remotePlayers: new Map([
          ["a", { name: "Alice", next: karaokeOutside }],
        ]),
      });
      try {
        open();
        render(createElement(PeerCard));
        assert.equal(
          screen.queryByRole("button", { name: "Pass the joint" }),
          null,
        );
        stub({ room: () => ({ roomId: "green-haze", copy: 1 }) });
        await act(async () => open());
        assert.ok(screen.getByRole("button", { name: "Pass the joint" }));
      } finally {
        cleanup();
        setActiveTier("teen");
        setWalkInVenue(null);
      }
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
