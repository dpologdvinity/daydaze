// Telescope HUD and App save integration: actual aim controls, real canvas
// filing through the photo album, legacy journal, and live-reach rejection.
import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import { installDom } from "../../../test-dom.ts";
import { createDefaultSave } from "../../../../game/save.ts";
import {
  aimFor,
  EMPTY_CELESTIAL,
  type CelestialMoment,
} from "../../../../game/hobbies/celestial.ts";
import { telescopeDesk } from "./session.ts";

describe("SkyPanel", () => {
  let restore: () => void;
  let react: typeof import("react");
  let rtl: typeof import("@testing-library/react");
  let Panel: typeof import("./SkyPanel.tsx").SkyPanel;
  let useCelestialJournal: typeof import("./useCelestialJournal.ts").useCelestialJournal;
  let weather: typeof import("../../../city/weather/daylight.ts");
  let moment: typeof import("./celestialMoment.ts").celestialMoment;
  let draw: typeof import("./eyepiece.ts").drawEyepiece;
  let album: typeof import("../../../albumSnaps.ts");
  let previousStorage: PropertyDescriptor | undefined;
  let downloads = 0;
  let failStorage = false;
  let contextAvailable = true;
  let strokes = 0;
  const values = new Map<string, string>();
  before(async () => {
    // Account and weather modules initialize outside the DOM, as other room
    // tests do, then React and the actual panel load with the installed DOM.
    ({ useCelestialJournal } = await import("./useCelestialJournal.ts"));
    weather = await import("../../../city/weather/daylight.ts");
    ({ celestialMoment: moment } = await import("./celestialMoment.ts"));
    ({ drawEyepiece: draw } = await import("./eyepiece.ts"));
    album = await import("../../../albumSnaps.ts");
    restore = installDom();
    previousStorage = Object.getOwnPropertyDescriptor(
      globalThis,
      "localStorage",
    );
    Object.defineProperty(globalThis, "localStorage", {
      configurable: true,
      value: {
        getItem: (key: string) => values.get(key) ?? null,
        setItem: (key: string, value: string) => {
          if (failStorage) throw new Error("full");
          values.set(key, value);
        },
      },
    });
    const context = {
      createRadialGradient: () => ({ addColorStop: () => {} }),
      fillRect: () => {},
      fillText: () => {},
      beginPath: () => {},
      moveTo: () => {},
      lineTo: () => {},
      stroke: () => {
        strokes++;
      },
      arc: () => {},
      fill: () => {},
      drawImage: () => {},
    };
    Object.defineProperty(window.HTMLCanvasElement.prototype, "getContext", {
      configurable: true,
      value: () => (contextAvailable ? context : null),
    });
    Object.defineProperty(window.HTMLCanvasElement.prototype, "toDataURL", {
      configurable: true,
      value: () => "data:image/png;base64,AA==",
    });
    Object.defineProperty(window.HTMLAnchorElement.prototype, "click", {
      configurable: true,
      value: () => {
        downloads++;
      },
    });
    react = await import("react");
    rtl = await import("@testing-library/react");
    ({ SkyPanel: Panel } = await import("./SkyPanel.tsx"));
  });
  after(() => {
    rtl.cleanup();
    telescopeDesk.set({
      open: false,
      requested: false,
      readReach: null,
      journal: EMPTY_CELESTIAL,
      record: null,
      setLens: null,
      adoptLegacy: null,
    });
    album.snaps.set({ list: [], loaded: false });
    weather.setDevHour(null);
    weather.setDevWeather(null);
    if (previousStorage)
      Object.defineProperty(globalThis, "localStorage", previousStorage);
    else Reflect.deleteProperty(globalThis, "localStorage");
    restore();
  });

  test("aims, shoots a real framed album image, and rejects a closed or cloudy telescope", async () => {
    weather.setDevHour(22);
    weather.setDevWeather("clear");
    let reach = true;
    values.set("daydaze-sky-v1:guest", JSON.stringify(["moon"]));
    function Harness() {
      const [save, setSave] = react.useState(() =>
        createDefaultSave("Observer"),
      );
      const latest = react.useRef(save);
      latest.current = save;
      useCelestialJournal(save, latest, setSave);
      return react.createElement(Panel);
    }
    const view = rtl.render(react.createElement(Harness));
    const click = (name: string) =>
      rtl.fireEvent.click(view.getByRole("button", { name, exact: true }));
    click("Use telescope");
    assert.equal(telescopeDesk.get().requested, true);
    await rtl.act(async () =>
      telescopeDesk.set({
        open: true,
        requested: false,
        readReach: () => reach,
      }),
    );
    assert.ok(telescopeDesk.get().journal.observed.includes("moon"));
    const center = aimFor("orion", moment());
    rtl.fireEvent.change(view.getByRole("slider", { name: /Azimuth/ }), {
      target: { value: 0 },
    });
    assert.equal(
      view
        .getByRole("button", { name: "Observe Orion" })
        .hasAttribute("disabled"),
      true,
    );
    rtl.fireEvent.change(view.getByRole("slider", { name: /Azimuth/ }), {
      target: { value: center.azimuth },
    });
    rtl.fireEvent.change(view.getByRole("slider", { name: /Elevation/ }), {
      target: { value: center.elevation },
    });
    click("Zoom lens");
    assert.equal(telescopeDesk.get().journal.lens, "zoom");
    click("Observe Orion");
    assert.ok(telescopeDesk.get().journal.observed.includes("orion"));
    assert.match(
      view.container.textContent ?? "",
      /Orion recorded in your sky journal/,
    );
    click("Photograph Orion");
    assert.ok(telescopeDesk.get().journal.photos.includes("orion"));
    assert.equal(downloads, 1);
    assert.equal(album.snaps.get().list[0]?.place, "Telescope - Orion");
    failStorage = true;
    click("Photograph Orion");
    assert.match(
      view.container.textContent ?? "",
      /album is full or unavailable/,
    );
    failStorage = false;
    reach = false;
    click("Photograph Orion");
    assert.equal(downloads, 2);
    reach = true;
    values.set("daydaze-save-v1", JSON.stringify({ profileId: "changed" }));
    click("Photograph Orion");
    assert.match(view.container.textContent ?? "", /Your profile changed/);
    values.delete("daydaze-save-v1");
    await rtl.act(async () => weather.setDevWeather("rain"));
    assert.ok(
      view
        .getByRole("button", { name: "Photograph Orion" })
        .hasAttribute("disabled"),
    );
    click("Close sky journal");
    assert.ok(view.getByRole("button", { name: "Use telescope" }));
    view.unmount();
  });

  test("a stale queued observation or equipment change cannot cross profiles", async () => {
    weather.setDevHour(22);
    weather.setDevWeather("clear");
    const latest = { current: createDefaultSave("Original") };
    const updates: ((
      save: ReturnType<typeof createDefaultSave>,
    ) => ReturnType<typeof createDefaultSave>)[] = [];
    const view = rtl.renderHook(
      ({ save }) =>
        useCelestialJournal(save, latest, (update) => updates.push(update)),
      { initialProps: { save: latest.current } },
    );
    telescopeDesk.set({ open: false, readReach: () => true });
    const aim = aimFor("orion", moment());
    assert.equal(telescopeDesk.get().record?.("orion", aim, false), false);
    telescopeDesk.set({ open: true, readReach: () => true });
    assert.equal(
      telescopeDesk
        .get()
        .record?.("orion", { azimuth: 0, elevation: 0 }, false),
      false,
    );
    assert.equal(telescopeDesk.get().record?.("orion", aim, false), true);
    telescopeDesk.get().setLens?.("zoom");
    telescopeDesk.get().adoptLegacy?.(["moon"]);
    const other = createDefaultSave("New profile");
    for (const update of updates) assert.equal(update(other), other);
    view.unmount();
  });

  test("eyepiece handles moon phases, other planets, fictional clouds and a missing canvas context", () => {
    const canvas = document.createElement("canvas");
    canvas.width = 320;
    canvas.height = 320;
    const clear: CelestialMoment = {
      hour: 22,
      rain: 0,
      day: 3,
      month: 1,
      cycle: 20_820,
    };
    for (const id of [
      "moon",
      "venus",
      "jupiter",
      "lantern-nebula",
      "orion",
    ] as const) {
      assert.ok(draw(canvas, id, aimFor(id, clear), clear, "wide"));
    }
    for (const cycle of [0, 7, 14, 21])
      assert.ok(
        draw(
          canvas,
          "moon",
          aimFor("moon", clear),
          { ...clear, cycle },
          "zoom",
        ),
      );
    assert.ok(
      draw(
        canvas,
        "moon",
        aimFor("moon", clear),
        { ...clear, rain: 1 },
        "wide",
      ),
    );
    assert.ok(strokes > 0);
    contextAvailable = false;
    assert.equal(
      draw(canvas, "moon", aimFor("moon", clear), clear, "wide"),
      false,
    );
    contextAvailable = true;
  });
});
