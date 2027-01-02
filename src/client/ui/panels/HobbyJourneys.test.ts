// Journey selection, pause/resume, next step and completion in the Collections page.
import assert from "node:assert/strict";
import { before, after, afterEach, describe, mock, test } from "node:test";
import { installDom } from "../../test-dom.ts";
import { createDefaultSave } from "../../../game/save.ts";
import {
  selectJourney,
  finishJourney,
  type JourneyId,
} from "../../../game/hobbies/journeys.ts";
import { ROOMS } from "../../../game/rooms.ts";

describe("HobbyJourneys", () => {
  let restore: () => void;
  let h: typeof import("react").createElement;
  let rtl: typeof import("@testing-library/react");
  let Panel: typeof import("./HobbyJourneys.tsx").HobbyJourneys;
  before(async () => {
    restore = installDom();
    h = (await import("react")).createElement;
    rtl = await import("@testing-library/react");
    Panel = (await import("./HobbyJourneys.tsx")).HobbyJourneys;
  });
  after(() => restore());
  afterEach(() => rtl.cleanup());

  test("starts a route, provides its next step, pauses and resumes before any progress", () => {
    const save = structuredClone(createDefaultSave("Mango"));
    const onSelect = mock.fn((_id: JourneyId | null) => undefined);
    const onFinish = mock.fn((_framed: readonly string[]) => undefined);
    const onMap = mock.fn();
    const props = { save, onSelect, onFinish, onMap, framedPlaces: [] };
    const view = rtl.render(h(Panel, props));
    assert.equal(view.queryByRole("region", { name: "Current journey" }), null);
    rtl.fireEvent.click(
      view.getByRole("button", { name: "Start A second life" }),
    );
    assert.equal(onSelect.mock.calls[0]?.arguments[0], "second-life");
    const selected = selectJourney(save, "second-life");
    view.rerender(h(Panel, { ...props, save: selected }));
    assert.match(
      view.getByRole("status").textContent ?? "",
      /Next: Find an antique/,
    );
    assert.ok(
      view
        .getByRole("button", { name: "Finish journey" })
        .hasAttribute("disabled"),
    );
    rtl.fireEvent.click(view.getByRole("button", { name: "Open city map" }));
    assert.equal(onMap.mock.callCount(), 1);
    rtl.fireEvent.click(view.getByRole("button", { name: "Pause journey" }));
    assert.equal(onSelect.mock.calls[1]?.arguments[0], null);
    view.rerender(h(Panel, { ...props, save: selectJourney(selected, null) }));
    rtl.fireEvent.click(
      view.getByRole("button", { name: "Resume A second life" }),
    );
    assert.equal(onSelect.mock.calls[2]?.arguments[0], "second-life");
  });

  test("shows pre-existing activity progress and completes a matching framed photo once", () => {
    const save = structuredClone(createDefaultSave("Mango"));
    save.photoAssignments = ["museum-archive"];
    const onSelect = mock.fn((_id: JourneyId | null) => undefined);
    const onFinish = mock.fn((_framed: readonly string[]) => undefined);
    const props = {
      save,
      onSelect,
      onFinish,
      onMap: mock.fn(),
      framedPlaces: [],
    };
    const view = rtl.render(h(Panel, props));
    assert.ok(view.getByRole("button", { name: "Resume Through the lens" }));
    const selected = selectJourney(save, "photo-wall");
    view.rerender(h(Panel, { ...props, save: selected }));
    assert.match(
      view.getByRole("status").textContent ?? "",
      /Next: Frame your photo/,
    );
    const framedPlaces = [ROOMS.museum.name];
    view.rerender(h(Panel, { ...props, save: selected, framedPlaces }));
    assert.match(
      view.getByRole("status").textContent ?? "",
      /All steps complete/,
    );
    rtl.fireEvent.click(view.getByRole("button", { name: "Finish journey" }));
    assert.deepEqual(onFinish.mock.calls[0]?.arguments[0], framedPlaces);
    view.rerender(
      h(Panel, {
        ...props,
        save: finishJourney(selected, framedPlaces),
        framedPlaces,
      }),
    );
    assert.equal(view.queryByRole("button", { name: "Finish journey" }), null);
    const row = view.getByRole("list", { name: "Journeys" });
    assert.match(row.textContent ?? "", /Completed/);
  });
});
