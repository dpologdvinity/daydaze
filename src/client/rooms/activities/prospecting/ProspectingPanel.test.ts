// Component test for ProspectingPanel: nothing outside a site room, digging,
// a wrong then right identification, grit polishing and the pendant button.
import assert from "node:assert/strict";
import { after, afterEach, before, describe, test } from "node:test";
import type { RoomId } from "../../../../game/rooms.ts";
import { installDom } from "../../../test-dom.ts";
import {
  VARIETIES,
  extract,
  gritPlan,
  identify,
  polish,
  seamId,
  seamVariety,
  type GemJournal,
} from "../../../../game/hobbies/gemProspecting.ts";

type Rtl = typeof import("@testing-library/react");
type Panel = typeof import("./ProspectingPanel.tsx");

describe("ProspectingPanel", () => {
  let restoreDom: () => void;
  let rtl: Rtl;
  let panel: Panel;
  let h: typeof import("react").createElement;

  before(async () => {
    restoreDom = installDom();
    h = (await import("react")).createElement;
    rtl = await import("@testing-library/react");
    panel = await import("./ProspectingPanel.tsx");
  });
  after(() => restoreDom());
  afterEach(() => rtl.cleanup());

  /** Renders the panel for `room` on `day`; every edit is applied and re-rendered. */
  function mount(
    start: GemJournal | undefined,
    room: RoomId = "forest",
    day = 5,
  ) {
    let journal = start;
    const props = () => ({ room, day, journal, onChange });
    const onChange = (
      edit: (j: GemJournal | undefined) => GemJournal | undefined,
    ) => {
      journal = edit(journal);
      view.rerender(h(panel.ProspectingPanel, props()));
    };
    const view = rtl.render(h(panel.ProspectingPanel, props()));
    const open = () => rtl.fireEvent.click(view.getByText("Prospect for gems"));
    return { view, open, get: () => journal };
  }

  test("shows nothing in a room without a site", () => {
    const { view } = mount(undefined, "apartment");
    assert.equal(view.container.textContent, "");
  });

  test("digs a seam once and shows the chipped stone's clues", () => {
    const { view, open, get } = mount(undefined);
    open();
    rtl.fireEvent.change(view.getByRole("slider"), {
      target: { value: "10" },
    });
    rtl.fireEvent.click(view.getAllByText("Dig here")[0]);
    const id = seamId("creek-bed", 5, 0);
    assert.equal(get()?.specimens[id]?.chipped, true);
    assert.ok(view.container.textContent?.includes("Rough stone (chipped)"));
    rtl.fireEvent.click(view.getByText("Close prospecting"));
    assert.ok(view.getByText("Prospect for gems"));
  });

  test("identifies (wrong then right), polishes and sets a pendant", () => {
    const site = "creek-bed" as const;
    let day = 5;
    // find a day where slot 0 is cuttable so the pendant button appears
    while (!VARIETIES[seamVariety(site, day, 0) ?? "quartz"].cuts) day++;
    const variety = seamVariety(site, day, 0);
    assert.ok(variety);
    const id = seamId(site, day, 0);
    const { view, open, get } = mount(
      extract(undefined, site, day, 0, 50),
      "forest",
      day,
    );
    open();
    const select = view.getByRole("combobox");
    const wrong = variety === "quartz" ? "garnet" : "quartz";
    rtl.fireEvent.change(select, { target: { value: wrong } });
    rtl.fireEvent.click(view.getByText("Identify"));
    assert.ok(view.container.textContent?.includes("Not quite"));
    assert.equal(get()?.specimens[id].stage, 0);
    rtl.fireEvent.change(select, { target: { value: variety } });
    rtl.fireEvent.click(view.getByText("Identify"));
    assert.equal(get()?.specimens[id].stage, 1);
    // wrong grit first: refused, then the right plan
    rtl.fireEvent.click(view.getByText("fine grit"));
    rtl.fireEvent.click(view.getByText("fine grit"));
    rtl.fireEvent.click(view.getByText("fine grit"));
    rtl.fireEvent.click(view.getByText("Polish"));
    assert.equal(get()?.specimens[id].stage, 1);
    assert.ok(view.container.textContent?.includes("It dulled"));
    for (const grit of gritPlan(variety))
      rtl.fireEvent.click(view.getByText(`${grit} grit`));
    rtl.fireEvent.click(view.getByText("Polish"));
    assert.equal(get()?.specimens[id].stage, 2);
    rtl.fireEvent.click(view.getByText("Set in a pendant"));
    assert.equal(get()?.specimens[id].set, true);
    assert.ok(view.container.textContent?.includes("Pendants: 1"));
  });

  test("renders a stored polished stone without a pendant button when uncuttable", () => {
    let day = 5;
    while (VARIETIES[seamVariety("shore-tideline", day, 0) ?? "quartz"].cuts)
      day++;
    const variety = seamVariety("shore-tideline", day, 0);
    assert.ok(variety);
    const id = seamId("shore-tideline", day, 0);
    const journal = polish(
      identify(extract(undefined, "shore-tideline", day, 0, 50), id, variety),
      id,
      gritPlan(variety),
    );
    const view = rtl.render(
      h(panel.ProspectingPanel, {
        room: "marina",
        day,
        journal,
        onChange: () => undefined,
      }),
    );
    rtl.fireEvent.click(view.getByText("Prospect for gems"));
    assert.ok(view.container.textContent?.includes("Polished"));
    assert.equal(view.queryByText("Set in a pendant"), null);
  });
});
