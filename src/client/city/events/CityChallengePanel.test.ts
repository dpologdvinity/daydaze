// Component tests for the discoverable local city challenge panel and its
// accessible game controls; dependencies emulate the shared clock and player.
import assert from "node:assert/strict";
import { after, afterEach, before, describe, test } from "node:test";
import { installDom } from "../../test-dom.ts";
import {
  flashMobStart,
  flashMobSpot,
} from "../../../game/city/events/flashMob.ts";
import {
  blackoutStart,
  blackoutSlotFrom,
  SUBSTATION,
} from "../../../game/city/events/blackout.ts";
import {
  celebrityStart,
  celebrityWhere,
} from "../../../game/city/events/celebrity.ts";
import type {
  ChallengeKind,
  CompletedChallenge,
  DanceCue,
} from "../../../game/city/events/challenges.ts";
import type { Vec2 } from "../../../game/core/walk.ts";
import {
  challengeMapTarget,
  type ChallengeEnvironment,
} from "./cityChallengeSession.ts";
import { clearCityMapRequest } from "../../ui/state/cityMapRequest.ts";

describe("CityChallengePanel", () => {
  let restore: () => void;
  let rtl: typeof import("@testing-library/react");
  let h: typeof import("react").createElement;
  let Panel: typeof import("./CityChallengePanel.tsx").CityChallengePanel;
  before(async () => {
    restore = installDom();
    ({ CityChallengePanel: Panel } = await import("./CityChallengePanel.tsx"));
    rtl = await import("@testing-library/react");
    h = (await import("react")).createElement;
  });
  afterEach(() => {
    rtl.cleanup();
    clearCityMapRequest();
  });
  after(() => restore());

  function fixture(
    kind: ChallengeKind,
    time: number,
    at: Vec2,
    preview = false,
    guest = true,
  ) {
    let now = time,
      mono = 0,
      position = at;
    const completions: CompletedChallenge[] = [],
      dances: DanceCue[] = [],
      shots: (() => void)[] = [];
    const dependencies: Omit<ChallengeEnvironment, "complete" | "dance"> = {
      clock: (candidate) => ({
        seconds: candidate === kind ? now : -1,
        preview,
      }),
      monotonic: () => mono,
      position: () => position,
      capture: (done) => {
        shots.push(done);
      },
      sound: () => {},
    };
    const view = rtl.render(
      h(Panel, {
        dependencies,
        guest,
        onDance: (d) => dances.push(d),
        onComplete: (r) => completions.push(r),
      }),
    );
    return {
      view,
      completions,
      dances,
      shots,
      advance(s: number) {
        now += s;
        mono += s;
      },
      move(next: Vec2) {
        position = next;
      },
    };
  }

  test("direction and map locate the mob; four accessible cues produce one live completion", async () => {
    const at = flashMobSpot(1000);
    const f = fixture("flashmob", flashMobStart(1000), [at[0] + 40, at[1]]);
    assert.match(f.view.container.textContent ?? "", /west/);
    const start = f.view.getByRole("button", { name: "Start challenge" });
    assert.equal(start.getAttribute("disabled"), "");
    rtl.fireEvent.click(
      f.view.getByRole("button", { name: "Show on city map" }),
    );
    assert.equal(challengeMapTarget.get().event?.kind, "flashmob");
    f.move(at);
    await rtl.waitFor(() =>
      assert.equal(start.hasAttribute("disabled"), false),
    );
    rtl.fireEvent.click(start);
    const expectedMoves: DanceCue[] = [];
    const moves: Record<string, DanceCue> = {
      Groove: "groove",
      "Two-step": "two-step",
      Shimmy: "shimmy",
    };
    for (let i = 0; i < 4; i++) {
      const status = await f.view.findByText(/^Now: /);
      const label = status.textContent?.replace("Now: ", "") ?? "";
      const move = moves[label];
      assert.ok(move);
      expectedMoves.push(move);
      rtl.fireEvent.click(f.view.getByRole("button", { name: label }));
      if (i !== 3) f.advance(4);
    }
    assert.ok(f.view.getByText(/Challenge completed!/));
    assert.equal(f.completions.length, 1);
    assert.deepEqual(f.dances, expectedMoves);
    rtl.fireEvent.click(f.view.getByRole("button", { name: "Try again" }));
    assert.ok(f.view.getByRole("button", { name: "Start challenge" }));
  });

  test("substation requires readiness and a wrong relay produces a visible wait", async () => {
    const f = fixture(
      "blackout",
      blackoutStart(blackoutSlotFrom(1000)),
      SUBSTATION,
      true,
    );
    assert.ok(f.view.getByText("Preview practice"));
    rtl.fireEvent.click(
      f.view.getByRole("button", { name: "Start challenge" }),
    );
    assert.ok(f.view.getByText(/^Get ready:/));
    f.advance(2);
    const instruction = await f.view.findByText(/^Now: /);
    const label = instruction.textContent?.replace("Now: ", "") ?? "";
    const wrong = ["Relay A", "Relay B", "Relay C"].find(
      (candidate) => candidate !== label,
    );
    assert.ok(wrong);
    rtl.fireEvent.click(f.view.getByRole("button", { name: wrong }));
    assert.match(
      f.view.getByLabelText("Challenge progress").textContent ?? "",
      /0\/3 steps/,
    );
    assert.ok(f.view.getByText(/^Get ready:/));
    f.advance(2);
    await f.view.findByText(/^Now: /);
    rtl.fireEvent.click(f.view.getByRole("button", { name: label }));
    assert.match(
      f.view.getByLabelText("Challenge progress").textContent ?? "",
      /1\/3 steps/,
    );
    rtl.fireEvent.click(
      f.view.getByRole("button", { name: "Leave challenge" }),
    );
    assert.equal(f.completions.length, 0);
  });

  test("account practice photo waits for a successful real capture and no local reward is shown", () => {
    const f = fixture(
      "celebrity",
      celebrityStart(1000) + 60,
      celebrityWhere(1000, 60),
      false,
      false,
    );
    assert.ok(f.view.getByText("Practice round"));
    rtl.fireEvent.click(
      f.view.getByRole("button", { name: "Start challenge" }),
    );
    rtl.fireEvent.click(f.view.getByRole("button", { name: "Spot the star" }));
    rtl.fireEvent.click(f.view.getByRole("button", { name: "Take a photo" }));
    assert.ok(f.view.getByText("Capturing photo…"));
    assert.equal(f.completions.length, 0);
    rtl.act(() => f.shots[0]?.());
    assert.ok(f.view.getByText(/Challenge completed!/));
    assert.ok(f.view.getByText("Practice result"));
    assert.equal(f.completions.length, 1);
  });
});
