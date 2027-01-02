// Tests for first-night onboarding choices and the existing immediate exit
// routes: the selected path is recorded before closing, or exploration skips it.
import assert from "node:assert/strict";
import { after, afterEach, before, describe, test } from "node:test";
import { DEFAULT_LOOK, type Look } from "../../../game/avatar/look.ts";
import { NIGHT_PATHS } from "../../../game/firstNight.ts";
import { installDom } from "../../test-dom.ts";

describe("Onboarding", () => {
  let restore: () => void;
  let rtl: typeof import("@testing-library/react");
  let h: typeof import("react").createElement;
  let Onboarding: typeof import("./Onboarding.tsx").Onboarding;

  before(async () => {
    restore = installDom();
    h = (await import("react")).createElement;
    rtl = await import("@testing-library/react");
    Onboarding = (await import("./Onboarding.tsx")).Onboarding;
  });
  after(() => restore());
  afterEach(() => rtl.cleanup());

  function mount() {
    const calls: string[] = [];
    const looks: Look[] = [];
    const view = rtl.render(
      h(Onboarding, {
        name: "Guest",
        look: DEFAULT_LOOK,
        onName: (name) => calls.push(name),
        onLook: (look) => looks.push(look),
        onCustomize: () => calls.push("closet"),
        onNight: (ladder) => calls.push(ladder),
        onDone: () => calls.push("done"),
      }),
    );
    return { calls, looks, view, q: rtl.within(view.container) };
  }

  test("each of the three night choices saves the path before onboarding ends", () => {
    for (const path of NIGHT_PATHS) {
      const { calls, q, view } = mount();
      rtl.fireEvent.click(q.getByRole("button", { name: "Next" }));
      rtl.fireEvent.click(q.getByRole("button", { name: "Next" }));
      assert.ok(q.getByRole("heading", { name: "Start your night" }));
      assert.equal(q.queryByText("Skip"), null);
      rtl.fireEvent.click(
        q.getByRole("button", { name: new RegExp(path.title) }),
      );
      assert.deepEqual(calls, ["Guest", path.ladder, "done"]);
      view.unmount();
    }
  });

  test("exploring or skipping from either early card never picks a night", () => {
    for (const step of [0, 1, 2]) {
      const { calls, q, view } = mount();
      for (let i = 0; i < step; i++) {
        rtl.fireEvent.click(q.getByRole("button", { name: "Next" }));
      }
      rtl.fireEvent.click(
        q.getByRole("button", { name: step === 2 ? "Just explore" : "Skip" }),
      );
      assert.deepEqual(calls, step === 0 ? ["done"] : ["Guest", "done"]);
      view.unmount();
    }
  });

  test("validating the name, customizing and filtering a starter look preserves the path choice", () => {
    const { calls, looks, q } = mount();
    const name = q.getByRole("textbox", { name: "Your name" });
    rtl.fireEvent.change(name, { target: { value: "!" } });
    rtl.fireEvent.keyDown(name, { key: "Enter" });
    assert.equal(
      q.getByRole("button", { name: "Next" }).hasAttribute("disabled"),
      true,
    );
    rtl.fireEvent.change(name, { target: { value: "Kat" } });
    rtl.fireEvent.keyDown(name, { key: "Enter" });
    assert.deepEqual(calls, ["Kat"]);
    rtl.fireEvent.click(
      q.getByRole("button", { name: "Customize in the closet" }),
    );
    assert.deepEqual(calls, ["Kat", "closet"]);
    rtl.fireEvent.change(q.getByLabelText("Build"), {
      target: { value: "masculine" },
    });
    rtl.fireEvent.change(q.getByLabelText("Hair"), {
      target: { value: "covered" },
    });
    assert.match(
      q.getByText(/No starter look has that mix/).textContent ?? "",
      /customize/,
    );
    rtl.fireEvent.change(q.getByLabelText("Build"), {
      target: { value: "feminine" },
    });
    rtl.fireEvent.change(q.getByLabelText("Hair"), {
      target: { value: "all" },
    });
    const radios = q.getAllByRole("radio");
    const other = radios.find(
      (radio) => radio.getAttribute("checked") === null,
    );
    assert.ok(other);
    rtl.fireEvent.click(other);
    assert.equal(looks.length, 1);
    rtl.fireEvent.click(q.getByRole("button", { name: "Next" }));
    rtl.fireEvent.click(q.getByRole("button", { name: /Street: Splat City/ }));
    assert.deepEqual(calls, ["Kat", "closet", "street", "done"]);
  });
});
