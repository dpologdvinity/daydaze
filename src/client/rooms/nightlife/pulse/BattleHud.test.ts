// Component test for BattleHud: renders idle difficulty & start buttons,
// transitions to active round with move buttons, and returns to idle on Step off.
import assert from "node:assert/strict";
import { after, afterEach, before, describe, test } from "node:test";
import { installDom } from "../../../test-dom.ts";

type Rtl = typeof import("@testing-library/react");
type ReactMod = typeof import("react");
type HudMod = typeof import("./BattleHud.tsx");
type SessionMod = typeof import("./battleSession.ts");

describe("BattleHud", () => {
  let restoreDom: () => void;
  let rtl: Rtl;
  let react: ReactMod;
  let hudMod: HudMod;
  let sessionMod: SessionMod;

  before(async () => {
    restoreDom = installDom();
    react = await import("react");
    rtl = await import("@testing-library/react");
    hudMod = await import("./BattleHud.tsx");
    sessionMod = await import("./battleSession.ts");
  });

  after(() => {
    sessionMod.leaveBattle();
    restoreDom();
  });

  afterEach(() => {
    rtl.cleanup();
    sessionMod.leaveBattle();
  });

  test("starts a battle, plays a move, and steps off", () => {
    const view = rtl.render(react.createElement(hudMod.PulseBattlePanel));
    assert.ok(view.getByRole("button", { name: "Battle the rival" }));
    rtl.fireEvent.click(view.getByRole("button", { name: "Legend" }));
    rtl.fireEvent.click(view.getByRole("button", { name: "Battle the rival" }));
    assert.ok(view.getByText(/R1 Warm-up/));
    const moveBtn = view
      .getByRole("group", { name: "Battle moves" })
      .querySelector("button");
    assert.ok(moveBtn);
    rtl.fireEvent.click(moveBtn);
    rtl.fireEvent.click(view.getByRole("button", { name: "Step off" }));
    assert.ok(view.getByRole("button", { name: "Battle the rival" }));
  });
});
