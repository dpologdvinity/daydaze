// Accessible journal actions, calm preference, false-lead feedback and the
// App save hook's idempotent updates through the shared progress ledger.
import assert from "node:assert/strict";
import { after, afterEach, before, describe, test } from "node:test";
import { installDom } from "../../test-dom.ts";
import { urbanLegendDesk, type LegendOutcome } from "./urbanLegendDesk.ts";
import {
  LEGENDS,
  type LegendJournal,
} from "../../../game/hobbies/urbanLegends.ts";
import { createDefaultSave, type SaveV1 } from "../../../game/save.ts";
import { setDevHour, setDevWeather } from "../weather/daylight.ts";
import { account } from "../../net/account.ts";
import {
  clearCityMapRequest,
  useCityMapRequest,
} from "../../ui/state/cityMapRequest.ts";

describe("urban legend notebook", () => {
  let restore: () => void;
  let rtl: typeof import("@testing-library/react");
  let h: typeof import("react").createElement;
  let Section: typeof import("./UrbanLegendSection.tsx").UrbanLegendSection;
  let useUrbanLegends: typeof import("./useUrbanLegends.ts").useUrbanLegends;
  before(async () => {
    restore = installDom();
    rtl = await import("@testing-library/react");
    h = (await import("react")).createElement;
    Section = (await import("./UrbanLegendSection.tsx")).UrbanLegendSection;
    useUrbanLegends = (await import("./useUrbanLegends.ts")).useUrbanLegends;
    setDevHour(12);
    setDevWeather("clear");
  });
  afterEach(() => {
    rtl.cleanup();
    urbanLegendDesk.set({ near: null, take: null, inspect: null });
    clearCityMapRequest();
  });
  after(() => {
    setDevHour(null);
    setDevWeather(null);
    restore();
  });
  test("shows all recurring hints, gates reach and announces misses or evidence", () => {
    let outcome: LegendOutcome = "recorded";
    const choices: boolean[] = [];
    const disabled = rtl.render(
      h(Section, { journal: undefined, onQuiet: () => undefined }),
    );
    assert.ok(
      disabled
        .getAllByRole("button", { name: "Read rumor" })
        .every((button) => button.hasAttribute("disabled")),
    );
    disabled.unmount();
    const take = () => outcome;
    urbanLegendDesk.set({ near: "ghost", take });
    const view = rtl.render(
      h(Section, {
        journal: undefined,
        onQuiet: (quiet) => choices.push(quiet),
      }),
    );
    const ghost = rtl.within(
      view.getByRole("region", { name: LEGENDS.ghost.title }),
    );
    const signal = rtl.within(
      view.getByRole("region", { name: LEGENDS.signal.title }),
    );
    assert.equal(
      signal
        .getByRole("button", { name: "Read rumor" })
        .hasAttribute("disabled"),
      true,
    );
    rtl.fireEvent.click(ghost.getByRole("button", { name: "Read rumor" }));
    assert.ok(view.getByText("Evidence updated in your journal."));
    const journal: LegendJournal = { steps: { ghost: 1 }, quiet: false };
    view.rerender(
      h(Section, { journal, onQuiet: (quiet) => choices.push(quiet) }),
    );
    assert.ok(ghost.getByText("No confirmed sighting now"));
    outcome = "miss";
    rtl.fireEvent.click(
      ghost.getByRole("button", { name: "Investigate sighting" }),
    );
    assert.ok(view.getByText(/Nothing unusual this time/));
    outcome = "unavailable";
    rtl.fireEvent.click(
      ghost.getByRole("button", { name: "Investigate sighting" }),
    );
    assert.ok(view.getByText("Approach the marker on foot."));
    rtl.act(() => setDevHour(22));
    assert.ok(ghost.getByText("Sighting active"));
    rtl.fireEvent.click(view.getByRole("checkbox"));
    assert.deepEqual(choices, [true]);
    view.rerender(
      h(Section, {
        journal: { steps: { ghost: 2 }, quiet: true },
        onQuiet: () => undefined,
      }),
    );
    assert.ok(ghost.getByText(/Moonlit apparition evidence/));
    assert.equal(ghost.queryByRole("button"), null);
    const map = rtl.renderHook(useCityMapRequest);
    rtl.fireEvent.click(view.getByRole("button", { name: "Find a landmark" }));
    assert.equal(map.result.current, true);
  });
  test("queued duplicate inspections reconcile on the current save", () => {
    const latest = { current: createDefaultSave("Mango") };
    const queued: ((save: SaveV1) => SaveV1)[] = [];
    rtl.renderHook(() =>
      useUrbanLegends(latest, (updater) => queued.push(updater), {
        current: false,
      }),
    );
    const inspect = urbanLegendDesk.get().inspect;
    assert.ok(inspect);
    inspect("ghost", LEGENDS.ghost.rumor, { hour: 22, rain: 0 });
    inspect("ghost", LEGENDS.ghost.rumor, { hour: 22, rain: 0 });
    assert.equal(queued.length, 2);
    const next = queued[0](latest.current);
    assert.equal(queued[1](next), next);
  });
  test("save hook rejects remote and duplicate attempts, persists calm mode and pays once", () => {
    const latest = { current: createDefaultSave("Mango") };
    const saved = () => latest.current;
    const traveling = { current: false };
    const setSave = (updater: (save: SaveV1) => SaveV1) => {
      latest.current = updater(latest.current);
    };
    const hook = rtl.renderHook(() =>
      useUrbanLegends(latest, setSave, traveling),
    );
    const inspect = urbanLegendDesk.get().inspect;
    assert.ok(inspect);
    const time = { hour: 22, rain: 0 };
    inspect("ghost", [0, 0], time);
    assert.equal(saved().secretChains, undefined);
    traveling.current = true;
    inspect("ghost", LEGENDS.ghost.rumor, time);
    assert.equal(saved().secretChains, undefined);
    traveling.current = false;
    inspect("ghost", LEGENDS.ghost.rumor, time);
    assert.equal(saved().secretChains?.legends?.steps.ghost, 1);
    hook.result.current(true);
    assert.equal(saved().secretChains?.legends?.quiet, true);
    inspect("ghost", LEGENDS.ghost.evidence, { hour: 12, rain: 0 });
    assert.equal(saved().progression.xp.fame, 0);
    inspect("ghost", LEGENDS.ghost.evidence, time);
    assert.equal(saved().progression.xp.fame, 40);
    inspect("ghost", LEGENDS.ghost.evidence, time);
    assert.equal(saved().progression.xp.fame, 40);
    assert.deepEqual(saved().progression.hobbies, ["legend:ghost"]);
    const previous = account.get();
    try {
      account.set({ signupPending: true });
      inspect("signal", LEGENDS.signal.rumor, time);
      inspect("signal", LEGENDS.signal.evidence, { hour: 20, rain: 0 });
      assert.equal(saved().secretChains?.legends?.steps.signal, 2);
      assert.equal(saved().progression.xp.fame, 40);
    } finally {
      account.set(previous);
    }
    hook.unmount();
    assert.equal(urbanLegendDesk.get().inspect, null);
  });
});
