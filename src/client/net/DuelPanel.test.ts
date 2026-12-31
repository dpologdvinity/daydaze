// Component tests for DuelPanel: verifies suit picker resets when a game ends
// or restarts while the panel stays mounted.
import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import { createElement } from "react";
import { installDom } from "../test-dom.ts";
import type { Table } from "../../game/cards/crazyEights.ts";

function makeTable(turn: "you" | "guard" = "you"): Table {
  return {
    deck: [{ rank: 2, suit: 0 }],
    pile: [{ rank: 5, suit: 1 }],
    you: [
      { rank: 8, suit: 0 },
      { rank: 3, suit: 2 },
    ],
    guard: [{ rank: 4, suit: 3 }],
    turn,
    suit: 1,
    winner: null,
    guardDid: "",
    rival: "Pal",
  };
}

describe("DuelPanel", () => {
  let restoreDom: () => void;
  let render: typeof import("@testing-library/react").render;
  let fireEvent: typeof import("@testing-library/react").fireEvent;
  let act: typeof import("@testing-library/react").act;
  let cleanup: typeof import("@testing-library/react").cleanup;
  let duel: typeof import("./duel.ts").duel;
  let DuelPanel: typeof import("./DuelPanel.tsx").DuelPanel;

  before(async () => {
    restoreDom = installDom();
    const rtl = await import("@testing-library/react");
    render = rtl.render;
    fireEvent = rtl.fireEvent;
    act = rtl.act;
    cleanup = rtl.cleanup;
    ({ duel } = await import("./duel.ts"));
    ({ DuelPanel } = await import("./DuelPanel.tsx"));
  });

  after(() => {
    cleanup();
    restoreDom();
  });

  test("clears the suit picker when the game ends and a new one starts", async () => {
    duel.set({
      invite: null,
      asked: null,
      note: "",
      game: {
        id: "p1",
        name: "Pal",
        seat: "you",
        moves: 0,
        table: makeTable("you"),
      },
    });
    // Query the render result, not `rtl.screen`: under `--test-isolation=none`,
    // `screen` stays bound to the first test file's jsdom document.body.
    const view = render(createElement(DuelPanel));

    // Open the suit picker by clicking the 8 card.
    const eightBtn = view.getByRole("button", { name: /8/ });
    fireEvent.click(eightBtn);
    assert.ok(view.getByRole("group", { name: "Call a suit" }));

    // End the game and start a new one while DuelPanel remains mounted.
    await act(async () => {
      duel.set({ game: null });
    });
    await act(async () => {
      duel.set({
        game: {
          id: "p2",
          name: "Bea",
          seat: "you",
          moves: 0,
          table: makeTable("you"),
        },
      });
    });

    assert.equal(view.queryByRole("group", { name: "Call a suit" }), null);
    assert.ok(view.getByRole("group", { name: "Your hand" }));
    cleanup();
  });

  test("clears the suit picker on a batched rematch with the same opponent", async () => {
    duel.set({
      invite: null,
      asked: null,
      note: "",
      game: {
        id: "p1",
        name: "Pal",
        seat: "you",
        moves: 0,
        table: makeTable("you"),
      },
    });
    // Query the render result, not `rtl.screen`: under `--test-isolation=none`,
    // `screen` stays bound to the first test file's jsdom document.body.
    const view = render(createElement(DuelPanel));

    fireEvent.click(view.getByRole("button", { name: /8/ }));
    assert.ok(view.getByRole("group", { name: "Call a suit" }));

    // Replace game directly with a fresh deal against the same opponent.
    await act(async () => {
      duel.set({
        game: {
          id: "p1",
          name: "Pal",
          seat: "you",
          moves: 0,
          table: makeTable("you"),
        },
      });
    });

    assert.equal(view.queryByRole("group", { name: "Call a suit" }), null);
    assert.ok(view.getByRole("group", { name: "Your hand" }));
    cleanup();
  });
});
