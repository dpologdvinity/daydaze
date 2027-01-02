// Online tests for the Runway Walk session: finishing a walk enters the
// "Counting votes" state, waits for the server verdict, falls back to NPCs on
// timeout, and cancels cleanly on leave.
import assert from "node:assert/strict";
import { afterEach, describe, test } from "node:test";
import {
  IN_ONLINE_CHILD,
  pretendOnline,
  runOnlineChild,
} from "../../../net/online.harness.test.ts";

runOnlineChild(import.meta.url);

if (IN_ONLINE_CHILD) {
  pretendOnline();
  const { PROGRAM_SECONDS } =
    await import("../../../../game/events/catwalk.ts");
  const { DEFAULT_LOOK } = await import("../../../../game/avatar/look.ts");
  const { ownLook } = await import("../../../ui/state/ownLook.ts");
  const { prizeDesk } = await import("../../../ui/state/prizeDesk.ts");
  const { cancelVerdictWait } = await import("../../../net/fashionVote.ts");
  const { runway, walk } = await import("./session.ts");

  describe("catwalk session online", () => {
    const initialDesk = prizeDesk.get();

    afterEach(() => {
      runway.leave();
      prizeDesk.set(initialDesk);
      ownLook.set({ look: null });
    });

    test("enters counting state on finish and falls back to NPC verdict when cancelled/no verdict", async () => {
      prizeDesk.set({ pending: null, shown: null, queue: [], later: [] });
      ownLook.set({ look: DEFAULT_LOOK });

      runway.start(1000);
      runway.tick(1000 + PROGRAM_SECONDS * 1000 + 1);
      assert.equal(walk.get().counting, true);
      assert.equal(walk.get().result, null);

      // Cancelling simulates the 3 s timeout resolving to null -> NPC fallback.
      cancelVerdictWait();
      await new Promise((r) => setTimeout(r, 10));
      assert.equal(walk.get().counting, false);
      assert.ok(walk.get().result);
      assert.ok(
        prizeDesk.get().pending?.game === "runway" ||
          prizeDesk.get().queue.some((q) => q.game === "fit-check"),
      );
    });

    test("leaving while counting clears state and ignores late resolution", async () => {
      prizeDesk.set({ pending: null, shown: null, queue: [], later: [] });
      ownLook.set({ look: DEFAULT_LOOK });

      runway.start(2000);
      runway.tick(2000 + PROGRAM_SECONDS * 1000 + 1);
      assert.equal(walk.get().counting, true);

      runway.leave();
      await new Promise((r) => setTimeout(r, 10));
      assert.equal(walk.get().counting, false);
      assert.equal(walk.get().result, null);
    });
  });
}
