// Hook tests for useGameClip: sets the active clip, clears it on null or
// unmount, and never clears a clip owned by a different game.
import assert from "node:assert/strict";
import { after, afterEach, before, describe, test } from "node:test";
import type { GameClipId } from "../../../../game/dance/moves.ts";
import { installDom } from "../../../test-dom.ts";
import { gameClip, useGameClip } from "./gameClip.ts";

type Rtl = typeof import("@testing-library/react");

const FIRST_CLIP: GameClipId = "dig";
const SECOND_CLIP: GameClipId = "dive-swan";

describe("useGameClip", () => {
  let restoreDom: () => void;
  let rtl: Rtl;
  let h: typeof import("react").createElement;

  before(async () => {
    restoreDom = installDom();
    h = (await import("react")).createElement;
    rtl = await import("@testing-library/react");
  });
  after(() => restoreDom());
  afterEach(() => {
    rtl.cleanup();
    gameClip.set({ move: null, by: null });
  });

  function ClipUser({ by, move }: { by: string; move: GameClipId | null }) {
    useGameClip(by, move);
    return null;
  }

  test("sets a clip, clears it when move turns null, and cleans up on unmount", () => {
    const view = rtl.render(h(ClipUser, { by: "dig-game", move: FIRST_CLIP }));
    assert.deepEqual(gameClip.get(), { move: FIRST_CLIP, by: "dig-game" });

    view.rerender(h(ClipUser, { by: "dig-game", move: null }));
    assert.deepEqual(gameClip.get(), { move: null, by: null });

    view.rerender(h(ClipUser, { by: "dig-game", move: FIRST_CLIP }));
    view.unmount();
    assert.deepEqual(gameClip.get(), { move: null, by: null });
  });

  test("leaves another game's active clip alone on null or unmount", () => {
    const view = rtl.render(h(ClipUser, { by: "game-a", move: FIRST_CLIP }));
    rtl.act(() => {
      gameClip.set({ move: SECOND_CLIP, by: "game-b" });
    });

    view.rerender(h(ClipUser, { by: "game-a", move: null }));
    assert.deepEqual(gameClip.get(), { move: SECOND_CLIP, by: "game-b" });

    view.unmount();
    assert.deepEqual(gameClip.get(), { move: SECOND_CLIP, by: "game-b" });
  });
});
