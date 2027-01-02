// Exercises the free show UI through its real pet desk, including a safe
// practice, scored training, accessory selection and interrupted adoption.
import assert from "node:assert/strict";
import { after, afterEach, before, describe, test } from "node:test";
import { installDom } from "../../../test-dom.ts";
import { HOBBY_HISTORY_LIMIT } from "../../../../game/progression/hobbyHistory.ts";
import { adopt, PET_KINDS } from "../../../../game/venues/outdoors/pet.ts";
import { recordPetShow } from "../../../../game/hobbies/petTraining.ts";

let restoreDom: () => void;
let rtl: typeof import("@testing-library/react");
let react: typeof import("react");
let Panel: (typeof import("./PetShowPanel.tsx"))["PetShowPanel"];
let Portrait: (typeof import("../../../ui/panels/PetPortraitCard.tsx"))["PetPortraitCard"];
let desk: (typeof import("./petDesk.ts"))["petDesk"];

describe("PetShowPanel", () => {
  before(async () => {
    restoreDom = installDom();
    react = await import("react");
    rtl = await import("@testing-library/react");
    ({ PetShowPanel: Panel } = await import("./PetShowPanel.tsx"));
    ({ petDesk: desk } = await import("./petDesk.ts"));
    ({ PetPortraitCard: Portrait } =
      await import("../../../ui/panels/PetPortraitCard.tsx"));
  });
  afterEach(() => {
    rtl.cleanup();
    desk.set({
      pet: null,
      name: "",
      complete: null,
      accountBound: false,
      act: null,
    });
  });
  after(() => restoreDom());

  function mount() {
    const pet = adopt("cat", "Mochi", 1);
    assert.ok(pet);
    desk.set({
      pet,
      name: "Player",
      complete: ({ show }) => {
        const current = desk.get().pet;
        assert.ok(current);
        desk.set({
          pet: { ...current, training: recordPetShow(current.training, show) },
        });
      },
      act: (change) => desk.set({ pet: change(desk.get().pet) }),
    });
    return rtl.render(react.createElement(Panel));
  }

  test("practice has no saved award; scored course grants a portrait and equippable accessory", () => {
    const ui = mount();
    rtl.fireEvent.click(ui.getByRole("button", { name: "Garden agility" }));
    rtl.fireEvent.click(ui.getByRole("button", { name: "Practice course" }));
    const run = () => {
      for (let i = 0; i < 5; i++) {
        const lanes = ui.getByRole("group", { name: "Agility lanes" });
        const rows = Array.from(lanes.querySelectorAll(".pet-agility-lane"));
        const goal = rows.findIndex(
          (row) => row.getAttribute("data-gate") === "true",
        );
        let at = rows.findIndex(
          (row) => row.getAttribute("data-pet") === "true",
        );
        while (at !== goal) {
          rtl.fireEvent.click(
            ui.getByRole("button", {
              name: at < goal ? "Move right" : "Move left",
            }),
          );
          at += at < goal ? 1 : -1;
        }
        const cue = ui.getByText(/Judge's cue:/).textContent?.split(": ")[1];
        assert.ok(cue);
        rtl.fireEvent.click(ui.getByRole("button", { name: cue }));
      }
    };
    run();
    assert.match(
      ui.getByRole("status").textContent ?? "",
      /Practice complete · 60/,
    );
    assert.equal(desk.get().pet?.training.shows, 0);
    rtl.fireEvent.click(ui.getByRole("button", { name: "Enter again" }));
    run();
    assert.match(
      ui.getByRole("status").textContent ?? "",
      /Bronze ribbon · 60/,
    );
    assert.equal(desk.get().pet?.training.shows, 1);
    assert.ok(ui.getByRole("img", { name: "Mochi portrait" }));
    assert.equal(
      ui
        .getByRole("button", { name: "Silver rosette · 80+" })
        .hasAttribute("disabled"),
      true,
    );
    rtl.fireEvent.click(ui.getByRole("button", { name: "Rose bow" }));
    assert.equal(desk.get().pet?.accessory, "rose-bow");
    assert.equal(
      ui.getByRole("button", { name: "Rose bow" }).getAttribute("aria-pressed"),
      "true",
    );
    rtl.fireEvent.click(ui.getByRole("button", { name: "None" }));
    assert.equal(desk.get().pet?.accessory, null);
  });

  test("changing adoption abandons a run before awarding it", () => {
    const ui = mount();
    rtl.fireEvent.click(ui.getByRole("button", { name: "Steady paws" }));
    rtl.fireEvent.click(ui.getByRole("button", { name: "Enter free show" }));
    react.act(() => desk.set({ pet: adopt("rabbit", "Clover", 2) }));
    assert.equal(ui.queryByRole("button", { name: "Sit" }), null);
    assert.ok(ui.getByRole("button", { name: "Enter free show" }));
    assert.equal(desk.get().pet?.training.shows, 0);
  });

  test("full account history prevents scored entry but leaves course practice available", () => {
    const ui = mount();
    const pet = desk.get().pet;
    assert.ok(pet);
    react.act(() =>
      desk.set({
        accountBound: true,
        pet: {
          ...pet,
          training: {
            ...pet.training,
            shows: HOBBY_HISTORY_LIMIT,
            showHistory: Array.from(
              { length: HOBBY_HISTORY_LIMIT },
              (_, i) => ({
                id: `pending-${i}`,
                sequence: i + 1,
                score: 60,
                accountPending: true,
              }),
            ),
          },
        },
      }),
    );
    assert.equal(
      ui
        .getByRole("button", { name: "Enter free show" })
        .hasAttribute("disabled"),
      true,
    );
    rtl.fireEvent.click(ui.getByRole("button", { name: "Garden agility" }));
    rtl.fireEvent.click(ui.getByRole("button", { name: "Practice course" }));
    assert.ok(ui.getByRole("group", { name: "Agility lanes" }));
    rtl.fireEvent.click(ui.getByRole("button", { name: "Leave show" }));
    assert.equal(desk.get().pet?.training.shows, HOBBY_HISTORY_LIMIT);
  });

  test("each species has an earned read-only portrait and the chosen grade accessory", () => {
    for (const kind of PET_KINDS) {
      const pet = adopt(kind, "Clover", 1);
      assert.ok(pet);
      const trained = {
        ...pet,
        accessory: "gold-rosette" as const,
        training: { ...pet.training, bestShow: 100, shows: 1 },
      };
      const ui = rtl.render(react.createElement(Portrait, { pet: trained }));
      assert.ok(ui.getByRole("img", { name: "Clover portrait" }));
      assert.ok(ui.getByText(/· Gold rosette/));
      assert.equal(ui.queryByRole("button", { name: "Gold rosette" }), null);
      ui.unmount();
    }
  });

  test("the unadopted state offers the zoo adoption route and scored entry requires its handler", () => {
    const empty = rtl.render(react.createElement(Panel));
    assert.ok(empty.getByText(/Adopt a pet at the zoo/));
    empty.unmount();
    const ui = mount();
    react.act(() => desk.set({ complete: null, act: null }));
    assert.equal(
      ui
        .getByRole("button", { name: "Enter free show" })
        .hasAttribute("disabled"),
      true,
    );
    rtl.fireEvent.click(ui.getByRole("button", { name: "Garden agility" }));
    rtl.fireEvent.click(ui.getByRole("button", { name: "Practice course" }));
    assert.ok(ui.getByRole("group", { name: "Agility lanes" }));
  });
});
