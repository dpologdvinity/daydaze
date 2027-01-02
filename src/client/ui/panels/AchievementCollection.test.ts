// Achievement collection controls, account refusal and persisted celebration.
import assert from "node:assert/strict";
import { after, afterEach, before, describe, test } from "node:test";
import { installDom } from "../../test-dom.ts";
import { createDefaultSave } from "../../../game/save.ts";
import {
  recordAchievementGame,
  refreshAchievements,
  claimAchievement,
  equipAchievement,
  dismissAchievement,
  verifiedAchievementStats,
} from "../../../game/economy/achievementProgress.ts";
import { NO_STATS } from "../../../game/economy/achievements.ts";

describe("Achievement collection", () => {
  let restore: () => void;
  let h: typeof import("react").createElement;
  let rtl: typeof import("@testing-library/react");
  let components: typeof import("./AchievementCollection.tsx");
  before(async () => {
    restore = installDom();
    h = (await import("react")).createElement;
    rtl = await import("@testing-library/react");
    components = await import("./AchievementCollection.tsx");
  });
  afterEach(() => rtl.cleanup());
  after(() => restore());

  test("browse, claim, equip, filter and unmask only earned milestones", async () => {
    let save = recordAchievementGame(
      { ...createDefaultSave("Kai"), bests: { bowling: 300 } },
      "bowling",
      "S",
      false,
    );
    const props = () => ({
      progress: save.achievements,
      guest: true,
      verified: NO_STATS,
      onClaim: async (id: string) => {
        save = claimAchievement(save, id, true);
        return true;
      },
      onEquip: (id: string | null) => {
        save = equipAchievement(save, id);
      },
    });
    const view = rtl.render(h(components.AchievementCollection, props()));
    assert.ok(view.getAllByText("???").length > 0);
    const row = () => {
      const item = view.getByText("Press Start").closest("li");
      assert.ok(item);
      return rtl.within(item);
    };
    await rtl.act(async () => {
      rtl.fireEvent.click(row().getByRole("button", { name: "Claim 10 XP" }));
    });
    view.rerender(h(components.AchievementCollection, props()));
    assert.ok(row().getByText("Reward claimed"));
    rtl.fireEvent.click(row().getByRole("button", { name: "Equip" }));
    view.rerender(h(components.AchievementCollection, props()));
    assert.ok(row().getByRole("button", { name: "Unequip" }));
    rtl.fireEvent.click(row().getByRole("button", { name: "Unequip" }));
    assert.equal(save.achievements?.equipped, null);
    rtl.fireEvent.click(view.getByRole("button", { name: "Earned only" }));
    assert.equal(view.queryByText("???"), null);
    rtl.fireEvent.click(view.getByRole("button", { name: "Show all" }));
    assert.ok(view.getAllByText("???").length > 0);
  });

  test("account rewards require verified evidence and refusals remain retryable", async () => {
    const save = refreshAchievements(
      { ...createDefaultSave("Kai"), bests: { bowling: 300 } },
      false,
    );
    const props = {
      progress: save.achievements,
      guest: false,
      verified: NO_STATS,
      onClaim: async () => false,
      onEquip: () => {},
    };
    const view = rtl.render(h(components.AchievementCollection, props));
    assert.equal(view.queryByRole("button", { name: /Claim/ }), null);
    view.rerender(
      h(components.AchievementCollection, {
        ...props,
        verified: verifiedAchievementStats(save.bests, []),
      }),
    );
    const row = view.getByText("Press Start").closest("li");
    assert.ok(row);
    await rtl.act(async () => {
      rtl.fireEvent.click(
        rtl.within(row).getByRole("button", { name: "Claim 10 XP" }),
      );
    });
    assert.match(view.getByRole("alert").textContent ?? "", /not confirmed/);
    view.rerender(
      h(components.AchievementCollection, {
        ...props,
        verified: verifiedAchievementStats(save.bests, []),
        onClaim: async () => {
          throw new Error("network");
        },
      }),
    );
    await rtl.act(async () => {
      rtl.fireEvent.click(
        rtl.within(row).getByRole("button", { name: "Claim 10 XP" }),
      );
    });
    assert.match(
      view.getByRole("alert").textContent ?? "",
      /could not be confirmed/,
    );
  });

  test("unlock celebration advances after dismissal and stays absent after acknowledgements", () => {
    const base = createDefaultSave("Kai");
    let save = recordAchievementGame(base, "bowling", "S", false);
    const props = () => ({
      progress: save.achievements,
      muted: true,
      onDismiss: (id: string) => {
        save = dismissAchievement(save, id);
      },
    });
    const view = rtl.render(
      h(components.AchievementMoment, { ...props(), progress: undefined }),
    );
    assert.equal(view.queryByRole("status"), null);
    view.rerender(h(components.AchievementMoment, props()));
    assert.match(view.getByRole("status").textContent ?? "", /Press Start/);
    rtl.fireEvent.click(view.getByRole("button", { name: "Dismiss" }));
    view.rerender(h(components.AchievementMoment, props()));
    assert.match(view.getByRole("status").textContent ?? "", /Beginner's Luck/);
    rtl.fireEvent.click(view.getByRole("button", { name: "View collection" }));
    assert.ok(save.achievements?.seen.includes("first-win"));
  });
});
