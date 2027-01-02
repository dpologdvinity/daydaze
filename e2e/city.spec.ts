// Playwright end-to-end tests for the open city: spawn and dock, zoom, driving
// and parking, fueling, courier contracts, the city map and taxis, buses,
// Uptown Park (field games, wildlife, dog park, band shell, farmers market),
// street food and shop hours, car meets, city finds, audio that loads only
// after a gesture, and street fights with police and injury. Client suite spec
// (e2e/config/playwright.config.ts).
//
// The city's first shader compile is synchronous on the CPU SwiftShader
// renderer, so timeouts are long and waits are on the canvas's `data-*`
// attributes (`data-frames` reaching 10, `data-city-car`, `data-player-x`,
// `data-taxi`, `data-bus-ride`, `data-heat`, ...), never waitForTimeout.
// Tests that depend on time of day or shop hours use Playwright's fake clock
// (`page.clock`) with `?time=`/`?date=` pins; those that must tick lazy
// panels under a paused clock use the `pollText`, `pollCanvasAttr` and
// `waitCityFrames` helpers below. Tests tagged `@city` in their title are
// the smoke set scripts/select-tests.ts prefers for broad city changes.
import { expect, test, type Locator, type Page } from "@playwright/test";
import { BUS_CYCLE, BUS_STOPS } from "../src/game/city/traffic/transit.ts";
import { flashMobSpot } from "../src/game/city/events/flashMob.ts";
import { SUBSTATION } from "../src/game/city/events/blackout.ts";
import { celebrityWhere } from "../src/game/city/events/celebrity.ts";
import {
  popupSite,
  popupSlotFrom,
  popupStart,
  POPUP_SLOT,
} from "../src/game/city/events/popups.ts";
import { popupStock } from "../src/game/city/events/popupMerchant.ts";
import { STALLS } from "../src/game/city/events/nightMarket.ts";
import { walkInArrival } from "../src/game/city/buildings/walkIns.ts";
import { CITY_AREA } from "../src/game/city/layout.ts";
import { isBlocked } from "../src/game/area.ts";
import {
  PEDESTRIANS,
  nearestPedestrians,
  pedestrianAt,
  pedestrianOut,
} from "../src/game/city/crowd/pedestrians.ts";
import { findPursuitSpawn } from "../src/game/wanted/pursuitSpawn.ts";
import { soundsFor } from "../src/audio/ambience.ts";
import { STREET_LOOP_IDS } from "../src/audio/soundIds.ts";
import { dockAction } from "./dock.ts";
import {
  LOW,
  STILL,
  VELVET,
  SAVE,
  readSave,
  collectErrors,
  skipOnboarding,
  seedSave,
  fromMenu,
  roomTitle,
  canvasOf,
  placeInCity,
} from "./client-helpers.ts";
import { recordTestMap } from "./test-map.ts";

// on main, record which files each test loads (e2e/test-map.ts), and cap retry timeouts
recordTestMap(test);

test.beforeEach(async ({ page }) => {
  await skipOnboarding(page);
});

// ?date= pins the calendar, so the winter-holidays dressing is deterministic.
test("seasonal dressing follows the preview date", async ({ page }) => {
  test.setTimeout(330_000);
  await page.goto(`${STILL}&room=city&date=2026-12-20`);
  await expect(canvasOf(page)).toHaveAttribute(
    "data-dressings",
    "winter-holidays",
    {
      timeout: 150_000,
    },
  );
});

test("a new player starts in the city, on Downtown's square @city", async ({
  page,
}) => {
  test.setTimeout(330_000);
  const errors = collectErrors(page);
  await page.goto("/?quality=low");
  await expect(roomTitle(page)).toHaveText("Downtown", { timeout: 150_000 });
  expect(errors).toEqual([]);
});

test("the city screen keeps only the essentials; the rest is in the menu @city", async ({
  page,
}) => {
  test.setTimeout(330_000);
  await page.goto(`${STILL}&room=city&time=12:00`);
  await expect(roomTitle(page)).toHaveText("Downtown", { timeout: 150_000 });
  // The city's Driving / Fishing game tabs are a row of their own, so they
  // are not counted. What's left: Dressing room, City map, the action bar
  // (at most three actions, such as Hail a taxi, Drive your car and Take a
  // seat, and More actions only when more compete), Say and Menu.
  for (const name of ["Dressing room", "City map", "Say", "Menu"])
    await expect(page.getByRole("button", { name, exact: true })).toBeVisible();
  const bar = page.getByRole("group", { name: "Room actions" });
  await expect(bar.getByRole("button").first()).toBeVisible();
  const tabs = page.getByRole("group", { name: "Games here" });
  await expect(tabs.getByRole("button")).toHaveCount(2);
  await expect
    .poll(
      async () =>
        (await page.getByRole("button").count()) -
        (await tabs.getByRole("button").count()),
    )
    .toBeLessThanOrEqual(8);
  const menu = page.getByRole("dialog", { name: "Menu" });
  await (await fromMenu(page, "Sound on")).click();
  await expect(menu.getByRole("button", { name: "Sound off" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(menu).toHaveCount(0);
});

test("the city dock shows three actions in a bar and the rest under More actions, by keyboard too @city", async ({
  page,
}) => {
  test.setTimeout(330_000);
  // beside Downtown's El stairs: the El to each other station, Drive and Take a
  // seat (the last to rank), so at least four actions compete for three slots
  await page.goto(`${LOW}&room=city&at=28,9.5`);
  const view = page.getByRole("img", { name: "3D room view" });
  await expect(view).toHaveAttribute("data-frames", "10", { timeout: 150_000 });
  const bar = page.getByRole("group", { name: "Room actions" });
  const el = bar.getByRole("button", {
    name: "Ride the El to Chinatown and Koreatown",
  });
  const seat = page.getByRole("button", { name: "Take a seat" });
  const more = page.getByRole("button", { name: "More actions", exact: true });
  await expect(el).toBeVisible({ timeout: 150_000 });
  // the first three sit in the bar; the seat waits behind the toggle, out of
  // sight and out of the tab order
  await expect(more).toHaveAttribute("aria-expanded", "false");
  await expect(seat).toHaveCount(0);
  await more.focus();
  await page.keyboard.press("Enter");
  await expect(more).toHaveAttribute("aria-expanded", "true");
  await expect(seat).toBeVisible();
  // Tab goes from the toggle into the list; Escape closes it and gives focus back
  await page.keyboard.press("Tab");
  await expect(
    page
      .getByRole("group", { name: "More actions" })
      .getByRole("button")
      .first(),
  ).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(more).toHaveAttribute("aria-expanded", "false");
  await expect(more).toBeFocused();
  await expect(seat).toHaveCount(0);
});

test("the plus and minus keys and the wheel zoom from the wide view in to her face and back", async ({
  page,
}) => {
  test.setTimeout(330_000);
  await page.goto(`${LOW}&room=lune&view=full`);
  const canvas = canvasOf(page);
  await expect(canvas).toHaveAttribute("data-frames", "10", {
    timeout: 150_000,
  });
  // The rig writes data-cam-* only while a zoom glides, so before the first
  // frame after a key it is absent (NaN, never "close"), and mid-glide it is
  // a transient value that can already satisfy a one-sided bound.
  const reading = async (name: string) =>
    Number((await canvas.getAttribute(name)) ?? NaN);
  const distance = () => reading("data-cam-distance");
  // + closes in, one press at a time, until her face fills the picture
  for (let i = 0; i < 12; i++) await page.keyboard.press("+");
  // the glide is over once three reads in a row (spread over some
  // hundred ms) agree; data-frames stops counting at 10, so it cannot gate this
  let last = NaN;
  let same = 0;
  const settled = async () => {
    const d = await distance();
    same = d === last ? same + 1 : 0;
    last = d;
    return same >= 2 ? d : NaN;
  };
  await expect.poll(settled, { timeout: 60_000 }).toBeLessThan(1);
  await expect.poll(distance).toBeGreaterThan(0.5);
  // it comes round to her front at about eye level for the portrait
  await expect
    .poll(() => reading("data-cam-front"), { timeout: 30_000 })
    .toBeLessThan(20);
  await expect.poll(() => reading("data-cam-elevation")).toBeLessThan(15);
  // typing a plus into the chat bar does not zoom
  const before = await distance();
  await page.getByPlaceholder("Say something").click();
  await page.keyboard.type("1+1");
  expect(await distance()).toBe(before);
  // the wheel and - pull back out
  await page.locator("canvas").hover();
  await page.mouse.wheel(0, 1500);
  await expect.poll(distance, { timeout: 60_000 }).toBeGreaterThan(before + 1);
  const wide = await distance();
  // out of the chat bar, whose typing the zoom keys leave alone
  await page.evaluate(() => {
    if (document.activeElement instanceof HTMLElement)
      document.activeElement.blur();
  });
  for (let i = 0; i < 4; i++) await page.keyboard.press("-");
  await expect.poll(distance, { timeout: 60_000 }).toBeGreaterThan(wide + 0.5);
});

test("the mouse wheel zooms in on your own character from the city's overview", async ({
  page,
}) => {
  test.setTimeout(330_000);
  const errors = collectErrors(page);
  await page.goto(`${LOW}&room=city`);
  const canvas = canvasOf(page);
  await expect(canvas).toHaveAttribute("data-frames", "10", {
    timeout: 240_000,
  });
  const box = await canvas.boundingBox();
  if (!box) throw new Error("no canvas");
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  // the overview is about 255 m out; 60 notches bring it to her face. Pixel
  // deltas scale (100 = a notch), so six events do it: each wheel call waits
  // on a rendered city frame, and 60 of them outlast the test under SwiftShader
  for (let i = 0; i < 6; i++) await page.mouse.wheel(0, -1000);
  await expect
    .poll(
      // no attribute yet (no zoom happened) reads as NaN, never "close"
      async () =>
        Number((await canvas.getAttribute("data-cam-distance")) ?? NaN),
      {
        timeout: 60_000,
      },
    )
    .toBeLessThan(1);
  expect(errors).toEqual([]);
});

test("the player drives their car down the avenue and parks it @city", async ({
  page,
}) => {
  test.setTimeout(600_000);
  const errors = collectErrors(page);
  await page.goto(`${LOW}&room=city`);
  const canvas = canvasOf(page);
  await expect(canvas).toHaveAttribute("data-city-car", "parked", {
    timeout: 180_000,
  });
  await expect(canvas).toHaveAttribute("data-parked-cars", "ready");
  // the custom shop: gold rims, a pink underglow and racing stripes, kept
  // with the car
  await (await fromMenu(page, "Customize")).click();
  await page.getByLabel("Rims").selectOption("gold");
  await page.getByLabel("Underglow").selectOption("pink");
  await page.getByLabel("Wrap").selectOption("stripes");
  await page.getByRole("button", { name: "Close menu" }).click();
  await (await dockAction(page, "Drive your car")).click();
  // she walks over from the square and gets in
  await expect(canvas).toHaveAttribute("data-city-car", "driving", {
    timeout: 120_000,
  });
  const dressing = page.getByRole("button", {
    name: "Dressing room",
    exact: true,
  });
  await expect(dressing).toBeDisabled();
  await expect(dressing).toHaveAttribute("aria-expanded", "false");
  // on a desktop the car drives on the keys; the pedals are for touch
  await page.keyboard.down("w");
  // it starts at x = 14; traffic is solid and wanders, and a car in the lane
  // can stop hers within a few meters, so moving off the curb is the proof
  await expect
    .poll(
      async () =>
        Math.abs(Number(await canvas.getAttribute("data-car-x")) - 14),
      { timeout: 120_000 },
    )
    .toBeGreaterThan(0.2);
  await page.keyboard.up("w");
  await expect(page.getByLabel("Speedometer")).toContainText("mph");
  // in the car: the horn, the radio and the headlights
  const extras = page.getByRole("group", { name: "In the car" });
  await extras.getByRole("button", { name: "Horn (H)" }).click();
  await extras.getByRole("button", { name: "Radio: off" }).click();
  await expect(extras).toContainText("Radio: Sugar FM");
  const lights = extras.getByRole("button", { name: "Headlights" });
  await lights.click();
  await expect(lights).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Leave the car" }).click();
  await expect(canvas).toHaveAttribute("data-city-car", "parked");
  await expect(dressing).toBeEnabled();
  // parked where it stopped: the save remembers the car and the spot
  const saved = await readSave(page);
  expect(saved.car?.id).toBe("quill-lite");
  expect(saved.car?.rims).toBe("gold");
  expect(saved.car?.glow).toBe("pink");
  expect(saved.car?.wrap).toBe("stripes");
  expect(Math.abs((saved.car?.at[0] ?? 14) - 14)).toBeGreaterThan(0.2);
  expect(errors).toEqual([]);
});

test("Uptown Park field games launch and score real movement @city", async ({
  page,
}) => {
  test.setTimeout(600_000);
  const url = `${LOW}&room=city&view=room&at=254,-279&cam=256,9,-265,246,0.16,-275&time=14:00&weather=clear`;
  await page.goto(url);
  const view = canvasOf(page);
  const launcher = page.getByRole("button", { name: "Park field games" });
  await expect(view).toHaveAttribute("data-frames", "10", { timeout: 180_000 });
  await launcher.click();
  await page.getByRole("button", { name: "Petal Hunt" }).click();
  await expect(view).toHaveAttribute("data-field-game", "hunt");
  await expect(page.getByRole("list", { name: "Petal clues" })).toContainText(
    "West of the duck pond",
  );
  await page.getByRole("button", { name: "Quit round" }).click();

  await launcher.click();
  await page.getByRole("button", { name: "Stoplight Sprint" }).click();
  await expect(view).toHaveAttribute("data-field-game", "stoplight");
  await expect(
    page.getByRole("region", { name: "Stoplight Sprint" }),
  ).toContainText("Park Avenue path");
  await page.getByRole("button", { name: "Quit round" }).click();

  await launcher.click();
  await page.getByRole("button", { name: "Fountain Dash" }).click();
  await expect(view).toHaveAttribute("data-field-game", "dash");
  await expect(
    page.getByRole("region", { name: "Fountain Dash" }),
  ).toContainText("0/8 checkpoints");
  await page.getByRole("button", { name: "Quit round" }).click();

  await launcher.click();
  await page.getByRole("button", { name: "Firefly Chase" }).click();
  await expect(view).toHaveAttribute("data-field-game", "chase");
  await expect(
    page.getByRole("region", { name: "Firefly Chase" }),
  ).toContainText("0/4 fireflies");
  await page.getByRole("button", { name: "Quit round" }).click();

  await launcher.click();
  await page.getByRole("button", { name: "Lantern Memory" }).click();
  await expect(view).toHaveAttribute("data-field-game", "memory");
  const memory = page.getByRole("region", { name: "Lantern Memory" });
  await expect(memory.getByRole("listitem")).toHaveCount(4);
  await memory.getByRole("button", { name: "Begin memory walk" }).click();
  await expect(memory.getByRole("list")).toHaveCount(0);
  // This fixed camera looks at the first lantern's ground ring. A real walk
  // counts, with no timed deadline on slow software-rendered browsers.
  await view.click({ position: { x: 640, y: 400 } });
  await expect(memory).toContainText("1/4 lanterns", { timeout: 90_000 });

  // Same-city fast travel replaces the avatar while this course stays mounted.
  // Even a warp back into the park ends the current round.
  await (await fromMenu(page, "City map")).click();
  const map = page.getByRole("dialog", { name: "City map" });
  const places = map.getByRole("region", { name: "Places" });
  await places.locator("summary", { hasText: "Uptown" }).click();
  await places.getByRole("button", { name: "Park field games" }).click();
  await expect(map).toBeHidden();
  await expect(memory).toContainText("Round ended.", { timeout: 150_000 });
  await expect(view).toHaveAttribute("data-field-game", "idle");

  await page.reload();
  await expect(launcher).toBeVisible({ timeout: 180_000 });
  await expect(memory).toHaveCount(0);
});

test("courier contact takes one deposit and starts a wanted contract", async ({
  page,
}) => {
  test.setTimeout(420_000);
  await seedSave(page, {
    car: {
      id: "quill-lite",
      color: "#3a6bff",
      at: [-55, 4],
      yaw: Math.PI / 2,
      fuel: 1,
    },
    coins: 100,
  });
  await page.goto(`${LOW}&room=city&at=-55,9`);
  const canvas = canvasOf(page);
  await expect(canvas).toHaveAttribute("data-city-car", "parked", {
    timeout: 180_000,
  });
  await (await dockAction(page, "Drive your car")).click();
  await expect(canvas).toHaveAttribute("data-city-car", "driving", {
    timeout: 120_000,
  });
  const contract = page.getByRole("region", { name: "Courier contract" });
  await expect(contract).toContainText("Downtown street contact");
  await contract.getByRole("button", { name: "Accept courier run" }).click();
  await expect.poll(async () => (await readSave(page)).coins).toBe(50);
  await expect
    .poll(async () => {
      const courier = (await readSave(page)).courier;
      return courier?.run?.health === 100 || courier?.result === "seized";
    })
    .toBe(true);
});

test("courier phone stays visible when both model variants fail", async ({
  page,
}) => {
  test.setTimeout(240_000);
  const failed = new Set<string>();
  await page.route("**/models/courier/classic-phone*.glb", async (route) => {
    await route.abort();
    failed.add(route.request().url());
  });
  await page.goto(
    `${LOW}&room=city&at=-114,-249&cam=-115,4,-255,-110,1.2,-248&debug=1`,
  );
  await expect.poll(() => failed.size, { timeout: 180_000 }).toBe(2);
  await page.waitForFunction(
    () => {
      const probe: unknown = Reflect.get(window, "__dd");
      if (typeof probe !== "object" || !probe) return false;
      const scene: unknown = Reflect.get(probe, "scene");
      if (typeof scene !== "object" || !scene) return false;
      const find: unknown = Reflect.get(scene, "getObjectByName");
      if (typeof find !== "function") return false;
      const fallback: unknown = Reflect.apply(find, scene, [
        "courier-fallback-classic-phone",
      ]);
      return typeof fallback === "object" && fallback !== null;
    },
    undefined,
    { timeout: 180_000 },
  );
});

test("a saved courier contract resumes in the city on reload", async ({
  page,
}) => {
  test.setTimeout(400_000);
  // Pause the clock so the responding officer cannot arrest the player during
  // the slow CI load and menu click; tick in short steps so lazy panels mount.
  const epoch = new Date(Date.now());
  await page.clock.install({ time: epoch });
  await page.clock.pauseAt(epoch);
  const run = { drop: 0, endsAt: epoch.getTime() + 300_000, health: 75 };
  await seedSave(page, {
    coins: 50,
    courier: { run, result: null, reputation: 0 },
  });
  await page.goto(`${STILL}&room=apartment`);
  await waitCityFrames(page);
  await pollText(page, roomTitle(page), "Downtown", 150_000);
  await expect(roomTitle(page)).toHaveText("Downtown");
  // Slow-runner budgets: the lazy panels and the persisted save land after the
  // 10th frame, and every other wait in this test already allows 150 s.
  await expect
    .poll(async () => (await readSave(page)).courier?.run, { timeout: 60_000 })
    .toEqual(run);
  expect((await readSave(page)).coins).toBe(50);
  const contract = page.getByRole("region", { name: "Courier contract" });
  await pollText(page, contract, "Courier · Uptown", 150_000);
  await expect(contract).toContainText(/Time \d+:\d{2} · Cargo 75%/);
  await expect(contract).toContainText("Get back in your car");
  await (await fromMenu(page, "City map")).click();
  const map = page.getByRole("dialog", { name: "City map" });
  const drop = map.getByText("Drop", { exact: true });
  await expect
    .poll(
      async () => {
        if ((await drop.count()) > 0) {
          const title = await drop.getAttribute("title");
          if (title === "Uptown") return title;
        }
        await page.clock.runFor(50);
        return (await drop.count()) > 0 ? await drop.getAttribute("title") : "";
      },
      { timeout: 150_000 },
    )
    .toBe("Uptown");
  await expect(
    map.getByRole("button", { name: "Uptown", exact: true }),
  ).toBeDisabled();
});

test("an adopted courier contract survives outside the city and resumes on return", async ({
  page,
}) => {
  test.setTimeout(330_000);
  await page.clock.install();
  await seedSave(page, { coins: 100 });
  await page.goto(`${STILL}&room=apartment&debug=1`);
  await expect(roomTitle(page)).toHaveText("Your apartment", {
    timeout: 150_000,
  });
  const run = { drop: 0, endsAt: Date.now() + 300_000, health: 75 };
  // Simulate a save written by a city tab on this origin.
  await page.evaluate(
    ([key, active]) => {
      const oldValue = localStorage.getItem(key);
      const value: unknown = JSON.parse(oldValue ?? "{}");
      if (typeof value !== "object" || value === null)
        throw new Error("No save");
      const newValue = JSON.stringify({
        ...value,
        coins: 50,
        courier: { run: active, result: null, reputation: 0 },
      });
      localStorage.setItem(key, newValue);
      window.dispatchEvent(
        new StorageEvent("storage", { key, oldValue, newValue }),
      );
    },
    [SAVE, run] as const,
  );
  await expect(page.getByLabel("50 coins", { exact: true })).toBeVisible();
  await page.clock.runFor(1000);
  expect((await readSave(page)).courier?.run).toEqual(run);
  await page.getByRole("button", { name: "Go to City", exact: true }).click();
  await expect(roomTitle(page)).toHaveText("Downtown", { timeout: 150_000 });
  await expect(
    page.getByRole("region", { name: "Courier contract" }),
  ).toContainText("Cargo 75%");
  expect((await readSave(page)).coins).toBe(50);
  expect((await readSave(page)).courier?.run).toEqual(run);
});

test("a car low on gas fills up at a pump for coins @city", async ({
  page,
}) => {
  test.setTimeout(420_000);
  const errors = collectErrors(page);
  // the car waits at Glow Gas's first pump with a fifth of a tank
  await seedSave(page, {
    car: {
      id: "quill-lite",
      color: "#3a6bff",
      at: [-76.8, -121],
      yaw: 0,
      fuel: 0.2,
    },
  });
  await page.goto(`${LOW}&room=city&at=-74,-118`);
  const canvas = canvasOf(page);
  await expect(canvas).toHaveAttribute("data-city-car", "parked", {
    timeout: 180_000,
  });
  await (await dockAction(page, "Drive your car")).click();
  await expect(canvas).toHaveAttribute("data-city-car", "driving", {
    timeout: 120_000,
  });
  await expect(page.getByLabel("Speedometer")).toContainText("Gas 20%");
  const fill = page.getByRole("button", { name: "Fill up: 32 coins" });
  await fill.click();
  await expect(page.getByLabel("Speedometer")).toContainText("Gas 100%");
  await expect(page.getByText("68 coins")).toBeVisible();
  expect(errors).toEqual([]);
});

test("walking into the Plaza's glowing door enters the Velvet Room @city", async ({
  page,
}) => {
  await page.goto(`${LOW}&room=plaza`);
  await expect(roomTitle(page)).toHaveText("Daydaze Plaza");
  // clicks need the camera rig's first frame, which can take seconds here
  await expect(page.locator("canvas")).toHaveAttribute(
    "data-frames",
    /[3-9]|10/,
  );
  // The spawn shot is fixed at the config's 1280x800 viewport: this pixel is the floor at the
  // door's center (0, -6.3), inside the portal's 0.7 m radius.
  await page.mouse.click(613, 488);
  await expect(roomTitle(page)).toHaveText("The Velvet Room", {
    timeout: 120_000,
  });
});

test("the city loads, the player walks with the keys, and the scene renders @city", async ({
  page,
}) => {
  test.setTimeout(330_000);
  const errors = collectErrors(page);
  await page.goto(`${LOW}&room=city`);
  await expect(roomTitle(page)).toHaveText("Downtown");
  const view = page.getByRole("img", { name: "3D room view" });
  // the city's first compile is the longest of any room's on SwiftShader
  await expect(view).toHaveAttribute("data-frames", "10", { timeout: 150_000 });
  // the lazy city writes its position from its first frame; wait for it
  await expect(view).toHaveAttribute("data-player-x", /-?\d/);
  const at = async () => ({
    x: Number(await view.getAttribute("data-player-x")),
    z: Number(await view.getAttribute("data-player-z")),
  });
  const start = await at();
  await page.keyboard.down("KeyD");
  await expect
    .poll(async () => {
      const now = await at();
      return Math.hypot(now.x - start.x, now.z - start.z);
    })
    .toBeGreaterThan(0.5);
  await page.keyboard.up("KeyD");
  expect(errors).toEqual([]);
});

test("the player strolls in her walk style on a short trip and hurries when a key is held", async ({
  page,
}) => {
  test.setTimeout(330_000);
  const errors = collectErrors(page);
  // the full-body camera: a click on the street beside her is a few meters
  await page.goto(`${LOW}&room=city&view=full`);
  const view = page.getByRole("img", { name: "3D room view" });
  await expect(view).toHaveAttribute("data-frames", "10", { timeout: 150_000 });
  await expect(view).toHaveAttribute("data-player-x", /-?\d/);
  const pace = async () => Number(await view.getAttribute("data-pace"));
  // a click a few meters off: a stroll, slower than the hurry (2.6 m/s)
  await page.mouse.click(800, 540);
  await expect.poll(pace).toBeGreaterThan(0);
  expect(await pace()).toBeLessThan(2.4);
  // a key held past a second: she hurries. Bound the wait in drawn frames, not
  // wall time: on the shared runner one software-rendered frame can block the
  // page for 20 s (a cold chunk of city), which ate the old 30 s poll whole
  // before the hurry (2.6) showed. It needs a second of frame time held, so
  // give up only after 60 frames and 5 s.
  await page.keyboard.down("KeyD");
  const hurried = await view.evaluate(
    (el) =>
      new Promise<number>((resolve) => {
        const start = performance.now();
        let frames = 0;
        // frames may stop altogether: a timer ends the wait too
        setTimeout(
          () => resolve(Number(el.getAttribute("data-pace"))),
          150_000,
        );
        const tick = () => {
          const shown = Number(el.getAttribute("data-pace"));
          if (
            shown >= 2.6 ||
            (++frames >= 60 && performance.now() - start > 5000)
          )
            resolve(shown);
          else requestAnimationFrame(tick);
        };
        tick();
      }),
  );
  expect(hurried).toBeGreaterThanOrEqual(2.6);
  await page.keyboard.up("KeyD");
  expect(errors).toEqual([]);
});

test("Space jumps in the city, once a press @city", async ({ page }) => {
  test.setTimeout(330_000);
  const errors = collectErrors(page);
  await page.goto(`${LOW}&room=city&view=full`);
  const view = page.getByRole("img", { name: "3D room view" });
  await expect(view).toHaveAttribute("data-frames", "10", { timeout: 150_000 });
  await expect(view).toHaveAttribute("data-player-x", /-?\d/);
  await expect(view).toHaveAttribute("data-jumps", "0");
  // a second press while still in the air does nothing; both presses land in
  // the same instant, because a slow renderer can outlast the jump between
  // frames and a late second press would be a legitimate new jump
  await page.keyboard.press("Space");
  await page.keyboard.press("Space");
  await expect(view).toHaveAttribute("data-jumps", "1");
  expect(errors).toEqual([]);
});

test("city fishing and driving do not take the player at the same time", async ({
  page,
}) => {
  test.setTimeout(600_000);
  // Follow view at noon avoids rendering the wide night overview across city
  // blocks on SwiftShader while walking ~160 m from the pier past z = 230.
  await page.goto(`${LOW}&room=city&view=full&time=12:00`);
  const canvas = canvasOf(page);
  await expect(canvas).toHaveAttribute("data-city-car", "parked", {
    timeout: 180_000,
  });
  await expect(canvas).toHaveAttribute("data-frames", "10", {
    timeout: 180_000,
  });
  await expect(canvas).toHaveAttribute("data-avatar", "ready", {
    timeout: 180_000,
  });
  await expect(canvas).toHaveAttribute("data-street", "ready", {
    timeout: 180_000,
  });
  await (await dockAction(page, "Drive your car")).click();
  await expect(canvas).toHaveAttribute("data-city-car", "driving", {
    timeout: 120_000,
  });
  await page.getByRole("button", { name: "Fishing", exact: true }).click();
  const panel = page.getByRole("region", { name: "Fishing" });
  await panel.getByRole("button", { name: "Go fishing" }).click();
  await expect(panel).toContainText("Leave the car before fishing");
  await panel.getByRole("button", { name: "Leave the car" }).click();
  await expect(canvas).toHaveAttribute("data-city-car", "parked");
  await panel.getByRole("button", { name: "Go fishing" }).click();
  await expect(
    panel.getByRole("button", { name: "Reel in and leave" }),
  ).toBeVisible();
  await (await dockAction(page, "Drive your car")).click();
  await expect(panel.getByRole("button", { name: "Go fishing" })).toBeVisible();
  await expect
    .poll(async () => Number(await canvas.getAttribute("data-player-z")), {
      timeout: 120_000,
    })
    .toBeGreaterThan(300);
  // The walk to the car is ~160 m, and the sim's per-frame step is capped, so
  // on a loaded SwiftShader shard it ran past any budget (#1122). The
  // pier-to-car route clearing every venue door is proven by the pure
  // walker test in src/game/city/traffic/carRoute.test.ts; here we put her on the
  // route just before the Coconut Grove door (z 244.5) and check the live
  // walk rounds the corner at (24, 256) toward x 64 without entering it
  // (#356); every room title seen on the way is kept.
  // Clear of the parked taxi hood at (23.5, 261.8); still before the (24, 256)
  // corner and Coconut Grove door (z 244.5).
  await placeInCity(page, [26, 262]);
  // the teleport cancelled the pier's approach; ask for the car again so the
  // route is planned from her new spot
  await (await dockAction(page, "Drive your car")).click();
  const titles = new Set<string>();
  await expect
    .poll(
      async () => {
        titles.add(await roomTitle(page).innerText());
        return Number(await canvas.getAttribute("data-player-x"));
      },
      { timeout: 300_000 },
    )
    .toBeGreaterThan(40);
  expect([...titles]).not.toContain("The Coconut Grove");
});

test("Plate Rush orders a dish and the courier drops it in hand", async ({
  page,
}) => {
  test.setTimeout(240_000);
  const errors = collectErrors(page);
  await page.goto(VELVET);
  await (await fromMenu(page, "Plate Rush")).click();
  const app = page.getByRole("dialog", { name: "Plate Rush" });
  await app.getByRole("button", { name: /Point and Eat Kitchen/ }).click();
  await app
    .getByRole("button", {
      name: "Order Adobo rice bowl from Point and Eat Kitchen",
    })
    .click();
  await page.keyboard.press("Escape");
  await expect(
    page
      .getByRole("status")
      .filter({ hasText: "The courier dropped off Adobo rice bowl." }),
  ).toBeVisible({ timeout: 120_000 });
  const held = page.getByRole("region", { name: "Held food" });
  await expect(held).toContainText("Adobo rice bowl");
  await held.getByRole("button", { name: "Eat it" }).click();
  await expect(held).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("the city map takes the player to Beachside and to a venue's door from its directory @city", async ({
  page,
}) => {
  // a cold city load plus two trips is over the default 180 s on a busy CPU
  test.setTimeout(330_000);
  await page.goto(`${LOW}&room=city`);
  await expect(roomTitle(page)).toHaveText("Downtown", { timeout: 150_000 });
  await (await fromMenu(page, "City map")).click();
  const map = page.getByRole("dialog", { name: "City map" });
  await expect(map).toBeVisible();
  // today's three challenges sit under the map
  await expect(
    map
      .getByRole("region", { name: "Today's challenges" })
      .getByRole("listitem"),
  ).toHaveCount(3);
  await map.getByRole("button", { name: "Beachside" }).click();
  await expect(map).toBeHidden();
  await expect(roomTitle(page)).toHaveText("Beachside", {
    timeout: 150_000,
  });
  // a second trip from the same city session: the directory lists venues by
  // neighborhood, and picking one lands at its door
  await (await fromMenu(page, "City map")).click();
  const places = page.getByRole("region", { name: "Places" });
  await places.locator("summary", { hasText: "Uptown" }).click();
  await places.getByRole("button", { name: "The Courtside Club" }).click();
  await expect(map).toBeHidden();
  await expect(roomTitle(page)).toHaveText("Uptown", { timeout: 150_000 });
});

test("the city map lists the week's events, and a club glows on its night", async ({
  page,
}) => {
  test.setTimeout(330_000);
  await page.goto(`${STILL}&room=city`);
  await (await fromMenu(page, "City map")).click();
  const events = page
    .getByRole("dialog", { name: "City map" })
    .getByRole("region", { name: "Events" });
  for (const name of [
    "Y2K night",
    "Latin night",
    "Chiptune night",
    "Fireworks",
  ])
    await expect(events).toContainText(name);
  await expect(events).toContainText(/in \d|on now/);
  // La Noche on Latin Night: the card says so and glows
  await page.goto(`${STILL}&room=la-noche&night=latin-night`);
  await expect(page.locator(".venue-event[data-night]")).toHaveText(
    /Latin night is on! (\d+h )?\d+m left/,
    { timeout: 150_000 },
  );
  await expect(page.locator(".night-glow")).toHaveCount(1);
});

test("annual festival preview follows the city date without replacing weekly events", async ({
  page,
}) => {
  test.setTimeout(330_000);
  await page.goto(`${STILL}&room=city&date=2027-10-31`);
  const view = canvasOf(page);
  await expect(view).toHaveAttribute("data-dressings", "autumn,halloween", {
    timeout: 150_000,
  });
  await (await fromMenu(page, "City map")).click();
  const map = page.getByRole("dialog", { name: "City map" });
  const annual = map.getByRole("region", { name: "Annual festivals" });
  await expect(annual).toContainText("Preview");
  const halloween = annual
    .getByRole("listitem")
    .filter({ hasText: "Halloween night" });
  await expect(halloween).toHaveAttribute("data-on", "true");
  await expect(halloween).toContainText("Planned");
  await expect(halloween).toContainText("7:00 PM");
  await expect(
    map.getByRole("region", { name: "Events", exact: true }),
  ).toContainText("Latin night");

  // The existing dev setter updates both mounted dressings and the calendar.
  await page.evaluate(
    "import('/src/client/city/weather/season.ts').then(m => { m.setDevDate('2027-06-26'); m.setDevFestivalTime('18:00'); })",
  );
  await expect(view).toHaveAttribute("data-dressings", "summer,pride");
  const pride = annual
    .getByRole("listitem")
    .filter({ hasText: "Pride festival" });
  await expect(pride).toHaveAttribute("data-on", "true");
  await expect(pride).toContainText("Jun 26, 2027");
  await page.evaluate(
    "import('/src/client/city/weather/season.ts').then(m => m.setDevDate(null))",
  );
  // Reset falls back to the pinned URL without carrying over the time override.
  await expect(halloween).toHaveAttribute("data-on", "true");
  await expect(view).toHaveAttribute("data-dressings", "autumn,halloween");
});

test("city audio files load only after a gesture", async ({ page }) => {
  test.setTimeout(330_000);
  const requests: string[] = [];
  page.on("request", (request) => {
    const id = new URL(request.url()).pathname.match(
      /^\/audio\/([^/]+)\.(ogg|mp3)$/,
    )?.[1];
    if (id) requests.push(id);
  });
  await page.goto("/?quality=low&still=1&room=city&time=12");
  await expect(roomTitle(page)).toHaveText("Downtown", { timeout: 150_000 });
  expect(requests).toEqual([]);
  await page.keyboard.press("Shift");
  const citySounds = ["city-day", ...soundsFor("city")];
  await expect
    .poll(() => citySounds.every((id) => requests.includes(id)), {
      timeout: 60_000,
    })
    .toBe(true);
  // The city's ambience, preloaded sounds, transit, and nearby food vendors.
  const vendorSounds = [
    "street-coffee",
    "street-popcorn",
    "street-chop",
    "street-ice",
    "street-pour",
    "street-bag",
    "street-register",
  ];
  expect(
    requests.every(
      (id) =>
        citySounds.includes(id) ||
        STREET_LOOP_IDS.some((loop) => loop === id) ||
        vendorSounds.includes(id),
    ),
  ).toBe(true);
});

test("night market recordings load only when nearby stalls open", async ({
  page,
}) => {
  test.setTimeout(330_000);
  const stall = STALLS.find((entry) => entry.steam);
  if (!stall) throw new Error("night market has no cooking stall");
  const requests = new Set<string>();
  page.on("request", (request) => {
    const id = new URL(request.url()).pathname.match(
      /^\/audio\/([^/]+)\.(ogg|mp3)$/,
    )?.[1];
    if (id) requests.add(id);
  });
  await page.clock.setFixedTime(new Date("2026-12-23T17:00:00Z"));
  await page.goto(
    `${STILL}&room=city&at=${stall.at[0]},${stall.at[1] + 3 * stall.facing}`,
  );
  await expect(canvasOf(page)).toHaveAttribute("data-frames", "10", {
    timeout: 240_000,
  });
  expect(requests.size).toBe(0);
  await page.keyboard.press("Shift");
  await expect
    .poll(() => requests.has("transit-door-open"), { timeout: 60_000 })
    .toBe(true);
  expect(requests.has("night-market-crowd")).toBe(false);
  expect(requests.has("night-market-sizzle")).toBe(false);
  await page.clock.setFixedTime(new Date("2026-12-24T01:00:00Z"));
  await expect
    .poll(
      () =>
        requests.has("night-market-crowd") &&
        requests.has("night-market-sizzle"),
      { timeout: 60_000 },
    )
    .toBe(true);
});

// Board a real scheduled bus, travel, and leave only when its doors reopen.
test("city bus: board at a stop, ride to the next stop and get off @city", async ({
  page,
}) => {
  test.setTimeout(420_000);
  const errors = collectErrors(page);
  // Keep rendering latency from consuming the boarding/exit windows.
  // The bus runs on the shared wall clock (#1840), so pause half a second
  // after a cycle boundary, when it has just opened its doors at stop 0.
  const cycleMs = BUS_CYCLE * 1000;
  const epoch = new Date(
    Math.ceil(Date.parse("2026-01-01T12:00:00Z") / cycleMs) * cycleMs + 500,
  );
  await page.clock.install({ time: new Date(epoch.getTime() - 60_000) });
  await page.clock.pauseAt(epoch);
  await page.goto(`${LOW}&room=city&view=full&time=12:00&at=-24,11`);
  const canvas = canvasOf(page);
  const panel = page.getByRole("region", { name: "City bus", exact: true });
  await expect
    .poll(
      async () => {
        await page.clock.runFor(16);
        return page.evaluate(
          () => document.querySelector("canvas")?.dataset.frames,
        );
      },
      { timeout: 180_000 },
    )
    .toBe("10");
  const board = panel.getByRole("button", {
    name: "Ride the bus",
    exact: true,
  });
  await expect(board).toBeEnabled({ timeout: 150_000 });
  await board.press("Enter");
  // A click made at an open stop must survive a delayed next frame.
  await page.clock.fastForward(12_000);
  await page.clock.runFor(32);
  await expect(canvas).toHaveAttribute("data-bus-ride", "riding");
  await expect(canvas).toHaveAttribute("data-city-car", "parked");
  await expect(canvas).toHaveAttribute("data-bus-stop", "-1", {
    timeout: 45_000,
  });
  const leave = panel.getByRole("button", { name: "Get off", exact: true });
  await expect(leave).toBeDisabled();
  await page.clock.fastForward(22_000);
  await page.clock.runFor(32);
  await expect(canvas).toHaveAttribute("data-bus-stop", "1");
  await expect(leave).toBeEnabled();
  await leave.press("Enter");
  await page.clock.fastForward(12_000);
  await page.clock.runFor(32);
  await expect(canvas).toHaveAttribute("data-bus-ride", "on-foot");
  await expect
    .poll(async () => {
      const x = Number(await canvas.getAttribute("data-player-x"));
      const z = Number(await canvas.getAttribute("data-player-z"));
      return BUS_STOPS.some((s) => Math.hypot(x - s.at[0], z - s.at[1]) < 0.1);
    })
    .toBe(true);
  const x = Number(await canvas.getAttribute("data-player-x"));
  const z = Number(await canvas.getAttribute("data-player-z"));
  await page.keyboard.down("KeyD");
  for (let i = 0; i < 8; i++) await page.clock.fastForward(250);
  await expect
    .poll(async () =>
      Math.hypot(
        Number(await canvas.getAttribute("data-player-x")) - x,
        Number(await canvas.getAttribute("data-player-z")) - z,
      ),
    )
    .toBeGreaterThan(1);
  await page.keyboard.up("KeyD");
  expect(errors).toEqual([]);
});

// data-wildlife is the count ParkWildlife decides to draw, set as soon as the
// player is near; it must not wait for the animals' models (#1093). One test
// per tier so each gets its own cold-load budget.
// The low tier keeps one deer, one rabbit and the fox (wildlifeFor); the high
// tier adds the doe and more.
for (const [tier, count] of [
  ["low", "3"],
  ["high", "6"],
] as const)
  test(`the park's wildlife appears near the park on the ${tier} tier`, async ({
    page,
  }) => {
    test.setTimeout(330_000);
    const errors = collectErrors(page);
    await page.goto(`/?quality=${tier}&room=city&at=268,-279`);
    await expect(page.locator("canvas")).toHaveAttribute(
      "data-wildlife",
      count,
      { timeout: 240_000 },
    );
    expect(errors).toEqual([]);
  });

test("farmers market: open on a weekend, a vendor greets you and a bunch of carrots goes to your groceries", async ({
  page,
}) => {
  test.setTimeout(330_000);
  const errors = collectErrors(page);
  // by the first west stall, Marigold Roots (the market is forced open)
  await page.goto(
    "/?quality=low&room=city&time=11:00&market=1&at=244.7,-309.6",
  );
  await expect(page.locator("canvas")).toHaveAttribute("data-market", "open", {
    timeout: 240_000,
  });
  await expect(page.locator("canvas")).not.toHaveAttribute(
    "data-market-items",
    "0",
  );
  const stall = page.getByRole("region", { name: /Marigold Roots/ });
  await expect(stall).toBeVisible({ timeout: 60_000 });
  // the vendor's greeting is a handwritten line, never the "..." placeholder
  await expect(stall.locator(".park-line")).toContainText("Hollis:");
  await expect(stall.locator(".park-line")).not.toContainText("...");
  await stall.getByRole("button", { name: /^Buy carrot: 18 coins$/ }).click();
  await expect(stall).toContainText("In your groceries: 1");
  const save = await readSave(page);
  expect(save.coins).toBe(82);
  expect(save.farm?.groceries.carrot).toBe(1);
  expect(errors).toEqual([]);
});

test("farmers market: shut on a weekday, the stalls stand bare", async ({
  page,
}) => {
  test.setTimeout(330_000);
  const errors = collectErrors(page);
  await page.goto(
    "/?quality=low&room=city&time=11:00&market=0&at=244.7,-309.6",
  );
  await expect(page.locator("canvas")).toHaveAttribute(
    "data-market",
    "closed",
    { timeout: 240_000 },
  );
  await expect(page.locator("canvas")).toHaveAttribute(
    "data-market-items",
    "0",
  );
  await expect(page.locator(".park-panel")).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("dog park: dogs romp in the yard, and your pet can be let off the leash", async ({
  page,
}) => {
  test.setTimeout(330_000);
  const errors = collectErrors(page);
  await seedSave(page, {
    pet: { kind: "labrador", name: "Biscuit", adoptedAt: 1, fedAt: Date.now() },
  });
  // inside the fence, by the gate (the low tier draws three of the four dogs)
  await page.goto("/?quality=low&room=city&time=14:00&market=0&at=265,-297");
  await expect(page.locator("canvas")).toHaveAttribute("data-dogs", "3", {
    timeout: 240_000,
  });
  const leash = page.getByRole("button", {
    name: "Let Biscuit off the leash",
  });
  await expect(leash).toBeVisible({ timeout: 60_000 });
  await expect(page.locator("canvas")).toHaveAttribute("data-pet-free", "0");
  await leash.click();
  await expect(page.locator("canvas")).toHaveAttribute("data-pet-free", "1", {
    timeout: 30_000,
  });
  await page.getByRole("button", { name: "Leash Biscuit up" }).click();
  await expect(page.locator("canvas")).toHaveAttribute("data-pet-free", "0", {
    timeout: 30_000,
  });
  expect(errors).toEqual([]);
});

// Walk-up purchasing must close exactly when the scheduled truck departs.
// Street-food tests share one paused clock so a vendor's hours cannot drift
// while the slow software renderer loads the city.
async function pauseAtNoon(page: Page) {
  await seedSave(page, { coins: 100 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  const epoch = new Date("2026-01-01T12:00:00Z");
  await page.clock.install({ time: new Date(epoch.getTime() - 60_000) });
  await page.clock.pauseAt(epoch);
}

/** Ticks the paused clock until a canvas data attribute reads `expected`. */
async function pollCanvasAttr(
  page: Page,
  attr: string,
  expected: string,
  timeout = 180_000,
) {
  const canvas = canvasOf(page);
  await expect
    .poll(
      async () => {
        await page.clock.runFor(100);
        return canvas.getAttribute(attr);
      },
      { timeout },
    )
    .toBe(expected);
}

test("ice-cream truck sells treats at its park stop and closes on departure", async ({
  page,
}) => {
  test.setTimeout(330_000);
  const errors = collectErrors(page);
  await pauseAtNoon(page);
  await page.goto(`${LOW}&room=city&view=full&time=12:00&at=254,-264`);
  const canvas = canvasOf(page);
  await pollCanvasAttr(page, "data-street-food", "ready");
  await page.clock.runFor(200);
  await expect(canvas).toHaveAttribute("data-ice-cream-stop", "0");
  await expect(canvas).toHaveAttribute("data-food-vendors", "12");
  const truck = page.getByRole("region", {
    name: "Ice-cream truck",
    exact: true,
  });
  await expect(truck).toBeVisible();
  await truck
    .getByRole("button", { name: "Vanilla cone · 5 coins", exact: true })
    .press("Enter");
  await expect(truck.locator("[data-food-receipt]")).toHaveText(
    "Vanilla cone purchased",
  );
  await expect(truck).toContainText("95 coins");
  await page.clock.fastForward(31_000);
  await page.clock.runFor(200);
  await expect(canvas).toHaveAttribute("data-ice-cream-stop", "-1");
  await expect(truck).toHaveCount(0);
  await expect.poll(() => readSave(page).then((save) => save.coins)).toBe(95);
  expect(errors).toEqual([]);
});

test("a pretzel cart sells a salted pretzel for coins", async ({ page }) => {
  test.setTimeout(330_000);
  const errors = collectErrors(page);
  await pauseAtNoon(page);
  await page.goto(`${LOW}&room=city&time=12:00&at=246,-267.4`);
  await pollCanvasAttr(page, "data-food-near", "pretzel");
  const cart = page.getByRole("region", { name: "Pretzels", exact: true });
  await cart
    .getByRole("button", { name: "Salted pretzel · 4 coins", exact: true })
    .press("Enter");
  await expect(cart.locator("[data-food-receipt]")).toHaveText(
    "Salted pretzel purchased",
  );
  await expect(cart).toContainText("96 coins");
  expect(errors).toEqual([]);
});

test("the imported hot dog cart is an orderable street vendor", async ({
  page,
}) => {
  test.setTimeout(420_000);
  const errors = collectErrors(page);
  await pauseAtNoon(page);
  await page.goto(`${LOW}&room=city&time=12:00&at=-18,15.6`);
  await pollCanvasAttr(page, "data-hotdog-model", "imported");
  await pollCanvasAttr(page, "data-food-near", "hot-dog");
  const hotDog = page.getByRole("region", { name: "Hot dogs", exact: true });
  await hotDog
    .getByRole("button", { name: "Classic hot dog · 6 coins", exact: true })
    .press("Enter");
  await expect(hotDog.locator("[data-food-receipt]")).toHaveText(
    "Classic hot dog purchased",
  );
  await expect(hotDog).toContainText("94 coins");
  expect(errors).toEqual([]);
});

test("missing street food models leave the original vendor working", async ({
  page,
}) => {
  test.setTimeout(600_000);
  await seedSave(page, { coins: 100 });
  const missing = [
    "ny-hotdog-cart.glb",
    "coffee-cart.glb",
    "coffee-cart-lo.glb",
    "vendor-market-table.glb",
  ];
  for (const file of missing)
    await page.route(`**/models/meshy/street/${file}`, (route) =>
      route.abort(),
    );
  const failures = Promise.all(
    missing.map((file) =>
      // cspell:disable-next-line
      page.waitForEvent("requestfailed", {
        predicate: (request) => request.url().endsWith(`/${file}`),
        timeout: 360_000,
      }),
    ),
  );
  // High exercises the coffee cart's full model and its distance fallback.
  await page.goto(
    `/?quality=high&still=1&prizehold=1&room=city&time=12:00&at=-18,15.6&debug=1`,
  );
  await failures;
  const canvas = canvasOf(page);
  await expect(canvas).toHaveAttribute("data-hotdog-model", "fallback", {
    timeout: 360_000,
  });
  await page.waitForFunction(
    () => {
      const probe: unknown = Reflect.get(window, "__dd");
      if (typeof probe !== "object" || !probe) return false;
      const scene: unknown = Reflect.get(probe, "scene");
      if (typeof scene !== "object" || !scene) return false;
      const find: unknown = Reflect.get(scene, "getObjectByName");
      if (typeof find !== "function") return false;
      const fallback: unknown = Reflect.apply(find, scene, [
        "market-table-fallback",
      ]);
      return typeof fallback === "object" && fallback !== null;
    },
    undefined,
    { timeout: 180_000 },
  );
  const vendor = page.getByRole("region", { name: "Hot dogs", exact: true });
  await vendor
    .getByRole("button", { name: "Classic hot dog · 6 coins", exact: true })
    .press("Enter");
  await expect(vendor.locator("[data-food-receipt]")).toHaveText(
    "Classic hot dog purchased",
  );
  await expect(vendor).toContainText("94 coins");
});

test("taxi: hail on a sidewalk, pick Beachside on the map, pay the fare and ride @city", async ({
  page,
}) => {
  test.setTimeout(600_000);
  const errors = collectErrors(page);
  await seedSave(page, { coins: 100 });
  // Near the start of the lane, the taxi still rolls in without a full
  // approach on a slow software renderer. Traffic time advances per frame.
  await page.goto(`${LOW}&room=city&view=full&time=12:00&at=-49,11`);
  const canvas = canvasOf(page);
  await expect(canvas).toHaveAttribute("data-frames", "10", {
    timeout: 300_000,
  });
  await (await dockAction(page, "Hail a taxi")).click();
  await expect(canvas).toHaveAttribute("data-taxi", "choosing", {
    timeout: 240_000,
  });
  const map = page.getByRole("dialog", { name: "City map" });
  await expect(map).toBeVisible();
  // the map prices every place
  const beach = map.getByRole("button", { name: /^Beachside · \d+ coins$/ });
  await beach.click();
  await expect(canvas).toHaveAttribute("data-taxi", "riding");
  // TAXI_SHOT=<path> saves the view from the back seat (the screenshot tool
  // freezes frames, so it cannot show a ride)
  if (process.env.TAXI_SHOT)
    await page.screenshot({ path: process.env.TAXI_SHOT });
  await page.getByRole("button", { name: "Skip the ride" }).click();
  await expect(canvas).toHaveAttribute("data-taxi", "idle");
  await expect
    .poll(async () => Number(await canvas.getAttribute("data-player-z")))
    .toBeGreaterThan(250);
  await expect(page.getByText("100 coins", { exact: true })).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("band shell: the park band plays mid-set, the bandleader chats and you can sit on a blanket", async ({
  page,
}) => {
  test.setTimeout(330_000);
  const errors = collectErrors(page);
  // 40 s into the 10:00 set, a few meters from the stage lawn
  await page.goto("/?quality=low&room=city&band=40&at=231.5,-286");
  const canvas = page.locator("canvas");
  await expect(canvas).toHaveAttribute("data-band", "playing", {
    timeout: 240_000,
  });
  await expect(canvas).toHaveAttribute("data-band-tune", "oh-susanna");
  await expect(canvas).not.toHaveAttribute("data-band-dolls", "0");
  const card = page.getByRole("region", { name: "Park band" });
  await expect(card).toContainText("Now playing: Oh! Susanna", {
    timeout: 60_000,
  });
  await expect(card).toContainText("next set at 10:30 AM");
  await expect(card.locator(".band-line")).toContainText("Bandleader:");
  await expect(card.locator(".band-line")).not.toContainText("...");
  // a blanket seat on the lawn
  await (await dockAction(page, "Take a seat")).click();
  await expect(canvas).toHaveAttribute("data-seated", /^park-blanket-/, {
    timeout: 60_000,
  });
  expect(errors).toEqual([]);
});

test("band shell: between sets the band is off and the card says when the next one is", async ({
  page,
}) => {
  test.setTimeout(330_000);
  const errors = collectErrors(page);
  // 15 minutes into the day's first half hour: the set is over
  await page.goto("/?quality=low&room=city&band=900&at=231.5,-286");
  await expect(page.locator("canvas")).toHaveAttribute("data-band", "off", {
    timeout: 240_000,
  });
  await expect(page.getByRole("region", { name: "Park band" })).toContainText(
    "Next set at 10:30 AM",
    { timeout: 60_000 },
  );
  expect(errors).toEqual([]);
});

test("city finds: pick up a sidewalk discovery and retain it after reload", async ({
  page,
}) => {
  test.setTimeout(240_000);
  await page.goto(`${STILL}&room=city&at=-71,-42&time=12:00`, {
    timeout: 150_000,
  });
  const pickup = page.getByRole("button", { name: "Pick up collectible" });
  await expect(pickup).toBeVisible({ timeout: 150_000 });
  await pickup.click();
  await expect
    .poll(() => readSave(page).then((save) => save.finds))
    .toContain("downtown-1");
  await expect(pickup).toHaveCount(0);
  await page.reload();
  await expect(canvasOf(page)).toHaveAttribute("data-frames", "10", {
    timeout: 150_000,
  });
  await expect(pickup).toHaveCount(0);
  await (await fromMenu(page, "Collections")).click();
  const journal = page.getByRole("dialog", { name: "Collections" });
  await journal.getByRole("button", { name: "City finds" }).click();
  await expect(journal).toContainText("City finds · 1 / 216");
  await expect(
    journal.getByRole("list", { name: "Downtown discoveries" }),
  ).toContainText("Downtown Sunburst pin");
});

test("physical shops stay accessible while counters close after hours", async ({
  page,
}) => {
  test.setTimeout(330_000);
  const beforeOpening = new Date("2026-12-23T09:00:00Z");
  await page.clock.install({ time: beforeOpening });
  await page.clock.setFixedTime(beforeOpening);
  await page.goto(`${STILL}&room=thrift-temple`);
  await expect(roomTitle(page)).toHaveText("Thrift Temple", {
    timeout: 150_000,
  });
  const shelf = page.getByRole("region", { name: "Thrift Temple furniture" });
  const buyFurniture = shelf.getByRole("button", { name: "Buy Velvet sofa" });
  await expect(shelf.getByText("Closed · opens today at 10 AM")).toBeVisible();
  await expect(buyFurniture).toBeDisabled();
  await page.getByRole("button", { name: "Shop at Thrift Temple" }).click();
  const shop = page.getByRole("dialog", { name: "Thrift Temple" });
  await expect(
    shop.getByRole("status").filter({ hasText: "Closed" }),
  ).toContainText("opens today at 10 AM");
  await expect(
    shop.getByRole("button", { name: "Buy", exact: true }).first(),
  ).toBeDisabled();
  await expect(
    shop.getByRole("button", { name: /^Pocket / }).first(),
  ).toBeDisabled();
  await expect(shop).toContainText("100 coins");
  // Run the service-status interval after each date jump, even on a busy runner.
  await page.clock.setFixedTime(new Date("2026-12-23T17:00:00Z"));
  await page.clock.fastForward(1000);
  await expect(
    shop.getByRole("button", { name: "Buy", exact: true }).first(),
  ).toBeEnabled();
  await page.clock.setFixedTime(new Date("2026-12-24T02:00:00Z"));
  await page.clock.fastForward(1000);
  await expect(
    shop.getByRole("button", { name: "Buy", exact: true }).first(),
  ).toBeDisabled();
  await expect(shop).toContainText("100 coins");
  await shop.getByRole("button", { name: "Close" }).click();
  await expect(shop).toBeHidden();
  await expect(shelf.getByText("Closed · opens Thu at 10 AM")).toBeVisible();
  await expect(buyFurniture).toBeDisabled();
  await page.clock.setFixedTime(new Date("2026-12-24T17:00:00Z"));
  await page.clock.fastForward(1000);
  await expect(shelf.getByText("Closed · opens Thu at 10 AM")).toHaveCount(0);
  await expect(buyFurniture).toBeEnabled();
});

test("walk-in shops show closing hours while the transport room is city", async ({
  page,
}) => {
  test.setTimeout(330_000);
  const salon = walkInArrival("city", "salon");
  const dealership = walkInArrival("city", "dealership");
  if (!salon || !dealership) throw new Error("Missing walk-in shop arrival");
  await page.clock.setFixedTime(new Date("2026-12-23T09:00:00Z"));
  await page.goto(
    `${STILL}&room=city&at=${salon.position.join(",")}&yaw=${salon.yaw}`,
  );
  const access = page.getByRole("button", { name: /Shop at the Blowout Bar/ });
  await expect(access).toContainText("Closed · opens today at 10 AM", {
    timeout: 150_000,
  });
  await access.press("Enter");
  const shop = page.getByRole("dialog", { name: "The Blowout Bar" });
  await expect(
    shop.getByRole("status").filter({ hasText: "Closed" }),
  ).toBeVisible();
  await expect(
    shop.getByRole("button", { name: "Buy", exact: true }).first(),
  ).toBeDisabled();
  await shop.getByRole("button", { name: "Close" }).press("Enter");
  await page.goto(
    `${STILL}&room=city&at=${dealership.position.join(",")}&yaw=${dealership.yaw}`,
  );
  const cars = page.getByRole("region", { name: "Cars for sale" });
  await expect(cars.getByText("Closed · opens today at 10 AM")).toBeVisible({
    timeout: 150_000,
  });
  await expect(
    cars.getByRole("button", { name: /^Buy the / }).first(),
  ).toBeDisabled();
  await page.clock.setFixedTime(new Date("2026-12-23T17:00:00Z"));
  await expect(cars.getByText("Closed · opens today at 10 AM")).toHaveCount(0);
});

test("street-food counters close overnight while their carts remain", async ({
  page,
}) => {
  test.setTimeout(330_000);
  await page.goto(`${LOW}&room=city&time=04:00&at=246,-267.4`);
  await expect(canvasOf(page)).toHaveAttribute("data-food-vendors", "0", {
    timeout: 150_000,
  });
  await expect(canvasOf(page)).toHaveAttribute(
    "data-ice-cream-active",
    "false",
  );
  await expect(page.getByText(/Pretzels · Closed/)).toBeVisible();
  await expect(page.getByRole("region", { name: "Pretzels" })).toHaveCount(0);
});

test("a barista shift can finish after its shop closes", async ({ page }) => {
  test.setTimeout(330_000);
  await page.clock.setFixedTime(new Date("2026-12-23T22:59:00Z"));
  await page.goto(`${STILL}&room=espresso-lab`);
  const panel = page.getByRole("region", { name: "Barista station" });
  await panel
    .getByRole("button", { name: "Start a shift" })
    .press("Enter", { timeout: 150_000 });
  await page.clock.setFixedTime(new Date("2026-12-23T23:01:00Z"));
  for (let i = 0; i < 8; i++)
    await panel.getByRole("button", { name: "Hand it over" }).press("Enter");
  await expect(panel).toContainText("Shift done");
  await expect(
    panel.getByRole("button", { name: "Work another shift" }),
  ).toHaveCount(0);
  await panel.getByRole("button", { name: "Clock out" }).press("Enter");
  await expect(
    panel.getByRole("button", { name: "Start a shift" }),
  ).toBeDisabled();
});

test("city car meet checks in a nearby parked car once", async ({ page }) => {
  test.setTimeout(330_000);
  const now = new Date("2026-12-24T12:05:00Z");
  await page.clock.setFixedTime(now);
  const { meetAt } = await import("../src/game/city/traffic/carMeets.ts");
  const meet = meetAt(now.getTime());
  await seedSave(page, {
    car: { id: "quill-lite", color: "#ff4fb3", at: meet.at, yaw: 0, fuel: 1 },
  });
  await page.goto(
    `/?room=city&quality=low&still=1&at=${meet.at[0] + 3},${meet.at[1]}`,
  );
  await expect(canvasOf(page)).toHaveAttribute("data-frames", "10", {
    timeout: 150_000,
  });
  await page.getByRole("button", { name: "Car meets", exact: true }).click();
  await page
    .getByRole("button", { name: "Show your car", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Checked in", exact: true }),
  ).toBeDisabled();
  await expect(
    page.getByText("Meets attended: 1", { exact: true }),
  ).toBeVisible();
  await expect
    .poll(() => page.evaluate((key) => localStorage.getItem(key), SAVE))
    .toContain(
      `"carMeets":${JSON.stringify({ slot: meet.slot, attended: 1 })}`,
    );
  await (await fromMenu(page, "City map")).click();
  const map = page.getByRole("dialog", { name: "City map" });
  const first = map.locator(
    `g[aria-label="Car meet: ${meet.theme} at ${meet.station.name}"]`,
  );
  await expect(first).toHaveCount(1);
  const next = meetAt(meet.ends);
  await page.clock.setFixedTime(new Date(meet.ends));
  await expect(
    map.locator(
      `g[aria-label="Car meet: ${next.theme} at ${next.station.name}"]`,
    ),
  ).toHaveCount(1);
  await expect(first).toHaveCount(0);
});

/** The mocked "now" for street-fight tests: noon, when the sidewalks are busy. */
const FIGHT_EPOCH = new Date("2026-12-24T12:00:00Z");

/**
 * Finds a pedestrian (every fifth, so the choice is deterministic and cheap)
 * who is out at noon on foot, is the only person within reach of a player
 * standing 1 m south of them, whose spot and the player's spot are walkable,
 * and for whom a foot officer can spawn. Returns the pedestrian's index and
 * where the player should stand. Throws if none qualifies.
 */
function findStreetFighter(epochMs: number) {
  const time = epochMs / 1000;
  for (let i = 0; i < PEDESTRIANS.length; i++) {
    if (i % 5 !== 0) continue;
    const person = PEDESTRIANS[i];
    if (person.dog || person.bike || !pedestrianOut(person, 12)) continue;
    const pose = pedestrianAt(person, time, { x: 0, z: 0, yaw: 0 });
    const playerAt: [number, number] = [pose.x, pose.z + 1.0];
    const near = nearestPedestrians(playerAt, time, 4, 2.5, 12, false);
    if (
      near.length === 1 &&
      near[0] === i &&
      !isBlocked(CITY_AREA, [pose.x, pose.z]) &&
      !isBlocked(CITY_AREA, playerAt) &&
      findPursuitSpawn(CITY_AREA, playerAt, 0) !== null
    ) {
      return { index: i, playerAt };
    }
  }
  throw new Error("no eligible street fighter pedestrian at noon");
}

/** Ticks the paused fake clock in 16 ms steps until the canvas has drawn 10 frames. */
async function waitCityFrames(page: Page) {
  await expect
    .poll(
      async () => {
        await page.clock.runFor(16);
        return page.evaluate(
          () => document.querySelector("canvas")?.dataset.frames,
        );
      },
      { timeout: 180_000 },
    )
    .toBe("10");
}

// Lazy panels retry on React timers that stay frozen under page.clock.pauseAt,
// so tick the clock in short steps until the expected text commits.
async function pollText(
  page: Page,
  locator: Locator,
  expected: string,
  timeout = 60_000,
) {
  await expect
    .poll(
      async () => {
        const text =
          (await locator.count()) > 0 ? await locator.textContent() : null;
        if (text?.includes(expected)) return text;
        await page.clock.runFor(50);
        return (await locator.count()) > 0
          ? ((await locator.textContent()) ?? "")
          : "";
      },
      { timeout },
    )
    .toContain(expected);
}

/** Presses Guard when the bout shows "Incoming!" and Guard is enabled; no-op once the bout is gone. */
async function guardIfIncoming(bout: Locator, guard: Locator) {
  if ((await bout.count()) === 0) return;
  const text = (await bout.textContent()) ?? "";
  if (text.includes("Incoming!") && (await guard.isEnabled())) {
    await guard.click();
  }
}

/**
 * Opens the city beside a chosen pedestrian with the fake clock paused at
 * `epoch`, provokes them, and returns the fighter, the "Street fight" panel
 * and the canvas once the bout has opened and the player's street heat is 20.
 */
async function startStreetFight(page: Page, epoch = FIGHT_EPOCH) {
  const fighter = findStreetFighter(epoch.getTime());
  await page.clock.install({ time: new Date(epoch.getTime() - 60_000) });
  await page.clock.pauseAt(epoch);
  await page.goto(
    `${LOW}&room=city&time=12:00&at=${fighter.playerAt[0].toFixed(2)},${fighter.playerAt[1].toFixed(2)}`,
  );
  await waitCityFrames(page);
  await page.clock.fastForward(150);
  const provoke = page.getByRole("button", {
    name: "Provoke pedestrian",
    exact: true,
  });
  await expect(provoke).toBeVisible();
  await provoke.click();
  const bout = page.getByRole("region", { name: "Street fight" });
  await expect(bout).toBeVisible();
  await page.clock.fastForward(150);
  const canvas = canvasOf(page);
  await expect(canvas).toHaveAttribute("data-heat", "20");
  return { fighter, bout, canvas };
}

/** Sets the dev player's walk target, as a tap on the street would (dev build: `__dd`). */
async function walkPlayerTo(page: Page, [x, z]: readonly [number, number]) {
  await page.waitForFunction(() => Reflect.get(window, "__dd") !== undefined);
  await page.evaluate(
    ([tx, tz]) => {
      const dd: unknown = Reflect.get(window, "__dd");
      if (typeof dd !== "object" || dd === null)
        throw new Error("missing __dd");
      const player: unknown = Reflect.get(dd, "player");
      if (typeof player !== "object" || player === null)
        throw new Error("missing __dd.player");
      const walk: unknown = Reflect.get(player, "walk");
      if (typeof walk !== "object" || walk === null)
        throw new Error("missing __dd.player.walk");
      Reflect.set(walk, "target", [tx, tz]);
    },
    [x, z] as const,
  );
}

// Walk toward a door portal while the clock is paused. Each fastForward(250)
// advances one frame capped at PlayerController's MAX_CATCH_UP (0.25 s), so
// even an injured player (0.65x speed) crosses the portal in a few frames
// without piling up slow SwiftShader rAF ticks like runFor(50) does.
async function walkThroughDoor(
  page: Page,
  target: readonly [number, number],
  room: string,
  timeout = 120_000,
) {
  const title = roomTitle(page);
  await expect
    .poll(
      async () => {
        // Check the destination first, so no new target is issued once the
        // player is already in the new room.
        const text =
          (await title.count()) > 0 ? await title.textContent() : null;
        if (text?.includes(room)) return text;
        // Re-aim every iteration while still outside (#1687): right after a
        // room swap __dd.player can still be the previous room's player while
        // the new scene's lazy models suspend, so a one-shot target can land
        // on a dead player.
        await walkPlayerTo(page, target);
        await page.clock.fastForward(250);
        return (await title.count()) > 0
          ? ((await title.textContent()) ?? "")
          : "";
      },
      { timeout },
    )
    .toContain(room);
}

// Configure the extended timeout statically on the enclosing scope so it
// applies to fixture setup too (unlike test.setTimeout inside the test body;
// #1656). It does not help the retry: e2e/test-map.ts clamps every retry to
// RETRY_TIMEOUT_MS (3 min), so this test must pass on its first attempt.
// A passing run takes 6.8-6.9 min on CI's software renderer (a loaded runner
// takes longer), and 480 s left 15% headroom: every failure was the clock
// running out in the final hospital-exit poll, which then reported the last
// room title it saw ("Daydaze Hospital"; #1687). 720 s leaves about 75%.
test.describe(() => {
  test.describe.configure({ timeout: 720_000 });

  test("street fight knockdown injures the player and persists through reload and hospital", async ({
    page,
  }) => {
    const errors = collectErrors(page);
    await seedSave(page, { coins: 100 });
    const { bout } = await startStreetFight(page);
    const recovery = page.getByRole("region", { name: "Recovery" });
    const encounter = page.getByRole("region", { name: "Street encounter" });

    // Advance the bout faster than the responding officer can close 11m
    // (fastForward clamps PlayerPursuit dt to 150ms per step while advancing
    // combat by the full 500ms) until the NPC lands a real knockdown.
    let injuredEndsAt: number | null = null;
    let sawKnockdown = false;
    for (let step = 0; step < 24; step++) {
      await page.clock.fastForward(500);
      if ((await bout.count()) > 0) {
        const text = (await bout.textContent()) ?? "";
        if (/Knockdowns [12] \/ \d/.test(text)) sawKnockdown = true;
      } else if ((await encounter.count()) > 0) {
        const text = (await encounter.textContent()) ?? "";
        if (text.includes("Your opponent won the bout.")) sawKnockdown = true;
      }
      const saved = (await readSave(page)).injury?.endsAt ?? null;
      if (saved !== null) {
        injuredEndsAt = saved;
        break;
      }
    }
    expect(sawKnockdown).toBe(true);
    expect(injuredEndsAt).toEqual(expect.any(Number));
    expect(injuredEndsAt ?? 0).toBeGreaterThan(FIGHT_EPOCH.getTime());
    await pollText(page, recovery, "Recovering");

    // Reload with the mocked clock still inside the 3-minute recovery window.
    // Verify persistence and UI directly without paying for a second 10-frame
    // software render before navigating to the hospital entrance.
    await page.reload();
    await expect
      .poll(async () => (await readSave(page)).injury?.endsAt ?? null, {
        timeout: 120_000,
      })
      .toBe(injuredEndsAt);
    await pollText(page, recovery, "Recovering");

    // Walk through the real city hospital door and confirm injury persists.
    await page.goto(`${LOW}&room=city&time=12:00&at=-30,-11.5`);
    await waitCityFrames(page);
    await walkThroughDoor(page, [-30, -14], "Daydaze Hospital");
    await expect(roomTitle(page)).toHaveText("Daydaze Hospital");
    await pollText(page, recovery, "Recovering");
    await expect
      .poll(async () => (await readSave(page)).injury?.endsAt ?? null, {
        timeout: 120_000,
      })
      .toBe(injuredEndsAt);

    // Take hospital treatment once, then exit through the real return portal.
    await page.getByRole("button", { name: "Treatment (20 coins)" }).click();
    await expect(page.getByRole("button", { name: /Treatment/ })).toHaveCount(
      0,
    );
    await expect.poll(async () => (await readSave(page)).coins).toBe(80);
    const treatedEndsAt = (await readSave(page)).injury?.endsAt ?? null;
    expect(treatedEndsAt).toEqual(expect.any(Number));
    expect(treatedEndsAt ?? Infinity).toBeLessThan(injuredEndsAt ?? 0);

    await walkThroughDoor(page, [0, 3.6], "Downtown");
    await expect(roomTitle(page)).toHaveText("Downtown");
    await pollText(page, recovery, "Recovering");
    await expect
      .poll(async () => (await readSave(page)).injury?.endsAt ?? null)
      .toBe(treatedEndsAt);
    expect((await readSave(page)).coins).toBe(80);
    expect(errors).toEqual([]);
  });
});

test("police break up a street fight and fleeing adds heat exactly once", async ({
  page,
}) => {
  test.setTimeout(420_000);
  const errors = collectErrors(page);
  const { bout, canvas } = await startStreetFight(page);
  const encounter = page.getByRole("region", { name: "Street encounter" });
  const guard = bout.getByRole("button", { name: "3 Guard" });

  // Block incoming strikes so the bout lasts until the foot officer arrives.
  let brokenUp = false;
  for (let step = 0; step < 70; step++) {
    await page.clock.fastForward(150);
    if ((await encounter.count()) > 0) {
      const text = (await encounter.textContent()) ?? "";
      if (text.includes("Police broke up the fight.")) {
        brokenUp = true;
        break;
      }
    }
    await guardIfIncoming(bout, guard);
  }
  expect(brokenUp).toBe(true);
  await expect(encounter).toContainText("Police broke up the fight.");
  await expect(bout).toHaveCount(0);
  await expect(canvas).toHaveAttribute("data-heat", "20");

  // Confirm stopFight released the opponent.
  const activeNpc = await page.evaluate(async () => {
    const stateSource = "/src/client/fight/state.ts";
    const mod: unknown = await import(/* @vite-ignore */ stateSource);
    if (typeof mod !== "object" || mod === null) return undefined;
    const fighting: unknown = Reflect.get(mod, "fighting");
    if (typeof fighting !== "object" || fighting === null) return undefined;
    const get: unknown = Reflect.get(fighting, "get");
    if (typeof get !== "function") return undefined;
    const value: unknown = Reflect.apply(get, fighting, []);
    const npc: unknown =
      typeof value === "object" && value !== null
        ? Reflect.get(value, "npc")
        : undefined;
    return npc;
  });
  expect(activeNpc).toBeNull();

  // Flee away from the officer, in z, with real Shift+move input. The officer's
  // side depends on the spawn (findPursuitSpawn), so read its pose from the
  // pursuit module and pick KeyW or KeyS from the camera's forward z, which
  // keeps the test independent of camera yaw.
  const playerZ = Number(await canvas.getAttribute("data-player-z"));
  const { officerZ, forwardZ } = await page.evaluate(async () => {
    const pursuitSource = "/src/client/city/traffic/PlayerPursuit.tsx";
    const mod: unknown = await import(/* @vite-ignore */ pursuitSource);
    const pursuer: unknown =
      typeof mod === "object" && mod !== null
        ? Reflect.get(mod, "pursuer")
        : null;
    const oz: unknown =
      typeof pursuer === "object" && pursuer !== null
        ? Reflect.get(pursuer, "z")
        : null;
    // Defaults (officer north, camera looking north) flee south with KeyS.
    let forwardZ = -1;
    const dd: unknown = Reflect.get(window, "__dd");
    const getFn: unknown =
      typeof dd === "object" && dd !== null ? Reflect.get(dd, "get") : null;
    const three: unknown =
      typeof dd === "object" && dd !== null ? Reflect.get(dd, "THREE") : null;
    const state: unknown =
      typeof getFn === "function" ? Reflect.apply(getFn, dd, []) : null;
    const camera: unknown =
      typeof state === "object" && state !== null
        ? Reflect.get(state, "camera")
        : null;
    const vec3: unknown =
      typeof three === "object" && three !== null
        ? Reflect.get(three, "Vector3")
        : null;
    if (typeof camera === "object" && camera !== null && vec3) {
      const dir: unknown =
        typeof vec3 === "function" ? Reflect.construct(vec3, []) : null;
      const getDir: unknown = Reflect.get(camera, "getWorldDirection");
      if (typeof getDir === "function" && dir) {
        Reflect.apply(getDir, camera, [dir]);
        const z: unknown = Reflect.get(dir, "z");
        if (typeof z === "number") forwardZ = z;
      }
    }
    return { officerZ: typeof oz === "number" ? oz : null, forwardZ };
  });
  // desired z direction: away from the officer (south when its z is unknown)
  const fleeSouth = officerZ === null ? true : playerZ >= officerZ;
  const moveKey = fleeSouth === forwardZ > 0 ? "KeyW" : "KeyS";

  const startX = Number(await canvas.getAttribute("data-player-x"));
  const startZ = Number(await canvas.getAttribute("data-player-z"));
  await page.keyboard.down("ShiftLeft");
  await page.keyboard.down(moveKey);
  let fledHeatSeen = false;
  for (let step = 0; step < 12; step++) {
    await page.clock.fastForward(100);
    if ((await canvas.getAttribute("data-heat")) === "30") {
      fledHeatSeen = true;
      break;
    }
  }
  expect(fledHeatSeen).toBe(true);
  const afterX = Number(await canvas.getAttribute("data-player-x"));
  const afterZ = Number(await canvas.getAttribute("data-player-z"));
  expect(Math.hypot(afterX - startX, afterZ - startZ)).toBeGreaterThanOrEqual(
    1.5,
  );

  // Keep running farther away: fleeing must add heat only once.
  for (let step = 0; step < 8; step++) {
    await page.clock.fastForward(100);
    await expect(canvas).toHaveAttribute("data-heat", "30");
  }
  await page.keyboard.up(moveKey);
  await page.keyboard.up("ShiftLeft");
  // The officer never caught up to the fleeing player.
  await expect(roomTitle(page)).toHaveText("Downtown");
  expect(errors).toEqual([]);
});

test("street fight opponent stays visible during a longer bout and exits when interrupted", async ({
  page,
}) => {
  test.setTimeout(420_000);
  const errors = collectErrors(page);
  const { fighter, bout } = await startStreetFight(page);
  const guard = bout.getByRole("button", { name: "3 Guard" });
  const encounter = page.getByRole("region", { name: "Street encounter" });

  // Reads, in the page, the fight's opponent id, whether its walker is
  // mounted and held for the fight, and whether a visible mesh stands at the
  // walker's position (a positive rendering check).
  const inspectOpponent = (index: number) =>
    page.evaluate(async (idx) => {
      const stateSource = "/src/client/fight/state.ts";
      const coldSource = "/src/client/world/cold.ts";
      const hitsSource = "/src/client/city/traffic/streetHits.ts";
      const knocksSource = "/src/game/city/traffic/streetKnocks.ts";
      const stateMod: unknown = await import(/* @vite-ignore */ stateSource);
      const coldMod: unknown = await import(/* @vite-ignore */ coldSource);
      const hitsMod: unknown = await import(/* @vite-ignore */ hitsSource);
      const knocksMod: unknown = await import(/* @vite-ignore */ knocksSource);
      if (
        typeof stateMod !== "object" ||
        !stateMod ||
        typeof coldMod !== "object" ||
        !coldMod ||
        typeof hitsMod !== "object" ||
        !hitsMod ||
        typeof knocksMod !== "object" ||
        !knocksMod
      )
        throw new Error("missing fight modules");
      const fighting: unknown = Reflect.get(stateMod, "fighting");
      const getFight: unknown =
        typeof fighting === "object" && fighting !== null
          ? Reflect.get(fighting, "get")
          : null;
      const status: unknown =
        typeof getFight === "function"
          ? Reflect.apply(getFight, fighting, [])
          : null;
      const npc: unknown =
        typeof status === "object" && status !== null
          ? Reflect.get(status, "npc")
          : undefined;
      const mountedWalkers: unknown = Reflect.get(coldMod, "mountedWalkers");
      const hasFn: unknown =
        typeof mountedWalkers === "object" && mountedWalkers !== null
          ? Reflect.get(mountedWalkers, "has")
          : null;
      const getWalkerFn: unknown =
        typeof mountedWalkers === "object" && mountedWalkers !== null
          ? Reflect.get(mountedWalkers, "get")
          : null;
      const mounted =
        typeof hasFn === "function"
          ? Boolean(Reflect.apply(hasFn, mountedWalkers, [idx]))
          : false;
      const walkerPos: unknown =
        typeof getWalkerFn === "function"
          ? Reflect.apply(getWalkerFn, mountedWalkers, [idx])
          : null;
      const wx: unknown =
        typeof walkerPos === "object" && walkerPos !== null
          ? Reflect.get(walkerPos, "x")
          : undefined;
      const wz: unknown =
        typeof walkerPos === "object" && walkerPos !== null
          ? Reflect.get(walkerPos, "z")
          : undefined;
      // Positive rendering check: confirm a visible Three.js walker group
      // with visible mesh descendants sits at the mounted walker's world pose.
      let visible = false;
      const dd: unknown = Reflect.get(window, "__dd");
      const scene: unknown =
        typeof dd === "object" && dd !== null ? Reflect.get(dd, "scene") : null;
      const traverse: unknown =
        typeof scene === "object" && scene !== null
          ? Reflect.get(scene, "traverse")
          : null;
      if (
        typeof wx === "number" &&
        typeof wz === "number" &&
        typeof traverse === "function"
      ) {
        const isChainVisible = (node: unknown): boolean => {
          let cur: unknown = node;
          while (typeof cur === "object" && cur !== null) {
            if (Reflect.get(cur, "visible") === false) return false;
            cur = Reflect.get(cur, "parent");
          }
          return true;
        };
        const hasVisibleMesh = (root: unknown): boolean => {
          let found = false;
          const walk: unknown =
            typeof root === "object" && root !== null
              ? Reflect.get(root, "traverse")
              : null;
          if (typeof walk === "function") {
            Reflect.apply(walk, root, [
              (child: unknown) => {
                if (
                  !found &&
                  typeof child === "object" &&
                  child !== null &&
                  Reflect.get(child, "isMesh") === true &&
                  isChainVisible(child)
                )
                  found = true;
              },
            ]);
          }
          return found;
        };
        Reflect.apply(traverse, scene, [
          (obj: unknown) => {
            if (visible || typeof obj !== "object" || obj === null) return;
            const pos: unknown = Reflect.get(obj, "position");
            if (typeof pos !== "object" || pos === null) return;
            const ox: unknown = Reflect.get(pos, "x");
            const oy: unknown = Reflect.get(pos, "y");
            const oz: unknown = Reflect.get(pos, "z");
            if (
              typeof ox !== "number" ||
              typeof oy !== "number" ||
              typeof oz !== "number"
            )
              return;
            if (
              Math.abs(oy - 0.14) < 0.1 &&
              Math.hypot(ox - wx, oz - wz) < 0.25 &&
              isChainVisible(obj) &&
              hasVisibleMesh(obj)
            )
              visible = true;
          },
        ]);
      }
      const walkerStateFn: unknown = Reflect.get(hitsMod, "walkerState");
      const streetSecondsFn: unknown = Reflect.get(hitsMod, "streetSeconds");
      const heldForFightFn: unknown = Reflect.get(knocksMod, "heldForFight");
      const held =
        typeof walkerStateFn === "function" &&
        typeof streetSecondsFn === "function" &&
        typeof heldForFightFn === "function"
          ? Boolean(
              Reflect.apply(heldForFightFn, null, [
                Reflect.apply(walkerStateFn, null, [idx]),
                Reflect.apply(streetSecondsFn, null, []),
              ]),
            )
          : false;
      return { npc, mounted, held, visible };
    }, index);

  // Stay in the bout across multiple Pedestrians.tsx REPICK cycles (0.75s):
  // 12 steps of 150 ms is 1.8 s, two cycles. Stay short of the foot officer's
  // arrival, which can be ~3 s when the spawn falls back to 12 m (it breaks
  // up the bout and would end it before the interruption below).
  for (let step = 0; step < 12; step++) {
    await page.clock.fastForward(150);
    await guardIfIncoming(bout, guard);
    const status = await inspectOpponent(fighter.index);
    expect(status).toEqual({
      npc: fighter.index,
      mounted: true,
      held: true,
      visible: true,
    });
  }
  await expect(bout).toBeVisible();

  // Directly apply a streetKnocks.knock event to verify how the active bout
  // and opponent handle interruption (vehicle collision physics is covered
  // separately from this sidewalk bout).
  await page.evaluate(async (idx) => {
    const hitsSource = "/src/client/city/traffic/streetHits.ts";
    const knocksSource = "/src/game/city/traffic/streetKnocks.ts";
    const hitsMod: unknown = await import(/* @vite-ignore */ hitsSource);
    const knocksMod: unknown = await import(/* @vite-ignore */ knocksSource);
    if (
      typeof hitsMod !== "object" ||
      !hitsMod ||
      typeof knocksMod !== "object" ||
      !knocksMod
    )
      throw new Error("missing street knock modules");
    const walkerStateFn: unknown = Reflect.get(hitsMod, "walkerState");
    const streetSecondsFn: unknown = Reflect.get(hitsMod, "streetSeconds");
    const knockFn: unknown = Reflect.get(knocksMod, "knock");
    if (
      typeof walkerStateFn !== "function" ||
      typeof streetSecondsFn !== "function" ||
      typeof knockFn !== "function"
    )
      throw new Error("missing street knock helpers");
    Reflect.apply(knockFn, null, [
      Reflect.apply(walkerStateFn, null, [idx]),
      Reflect.apply(streetSecondsFn, null, []),
      10,
      1,
      0,
    ]);
  }, fighter.index);

  await page.clock.fastForward(150);
  await expect(bout).toHaveCount(0);
  await expect(encounter).toContainText("The fight was interrupted.");
  const after = await inspectOpponent(fighter.index);
  expect(after.npc).toBeNull();
  expect(after.held).toBe(false);
  expect(errors).toEqual([]);
});

// Challenge clocks are fixed previews, but their panel reads the mounted
// player's live position. Keep the scene rendering and advance the paused
// virtual clock until the entry button actually becomes eligible. Keyboard
// activation avoids a pointer action waiting for a frozen animation frame.
async function openChallenge(page: Page, query: string, title: string) {
  const epoch = new Date(Date.now());
  await page.clock.install({ time: new Date(epoch.getTime() - 60_000) });
  await page.clock.pauseAt(epoch);
  await page.goto(`${LOW}&room=city&${query}`);
  await waitCityFrames(page);
  const panel = page.getByRole("region", { name: title });
  const start = panel.getByRole("button", { name: "Start challenge" });
  await expect
    .poll(
      async () => {
        await page.clock.fastForward(250);
        return (
          (await start.count()) === 1 &&
          (await start.isVisible()) &&
          (await start.isEnabled())
        );
      },
      { timeout: 150_000 },
    )
    .toBe(true);
  await expect(panel).toContainText("Preview practice");
  await start.press("Enter");
  return panel;
}

async function pressChallengeCue(page: Page, panel: Locator) {
  const status = panel.getByRole("status");
  await pollText(page, status, "Now:");
  const label = (await status.textContent())?.replace("Now: ", "") ?? "";
  const cue = panel.getByRole("button", { name: label, exact: true });
  await expect(cue).toBeEnabled();
  await cue.press("Enter");
}

test("city challenge pilots: flash mob dance cues and preview completion", async ({
  page,
}) => {
  test.setTimeout(330_000);
  const panel = await openChallenge(
    page,
    `flashmob=20&blackout=310&celebrity=160&at=${flashMobSpot(1000).join(",")}`,
    "Flash mob challenge",
  );
  for (let cue = 0; cue < 4; cue++) {
    await pressChallengeCue(page, panel);
    if (cue < 3) {
      await pollText(
        page,
        panel.getByLabel("Challenge progress"),
        `${cue + 1}/4 steps`,
      );
      await page.clock.fastForward(4000);
    }
  }
  await pollText(page, panel, "Challenge completed!");
  await expect(panel).toContainText("Preview result");
});

test("city challenge pilots: blackout relay restoration preview", async ({
  page,
}) => {
  test.setTimeout(330_000);
  const panel = await openChallenge(
    page,
    `flashmob=100&blackout=15&celebrity=160&at=${SUBSTATION.join(",")}`,
    "Grid restoration challenge",
  );
  for (let step = 0; step < 3; step++) {
    await page.clock.fastForward(1750);
    await pressChallengeCue(page, panel);
    if (step < 2)
      await pollText(
        page,
        panel.getByLabel("Challenge progress"),
        `${step + 1}/3 steps`,
      );
  }
  await pollText(page, panel, "Challenge completed!");
  await expect(panel).toContainText("Preview result");
});

test("city challenge pilots: celebrity discovery and actual snapshot preview", async ({
  page,
}) => {
  test.setTimeout(330_000);
  const panel = await openChallenge(
    page,
    `flashmob=100&blackout=310&celebrity=65&at=${celebrityWhere(1000, 65).join(",")}`,
    "Star sighting challenge",
  );
  await pressChallengeCue(page, panel);
  await pollText(page, panel.getByLabel("Challenge progress"), "1/2 steps");
  // Rendering and downloading a real snapshot can be slow on SwiftShader.
  // Keep game time paused while the actual browser capture completes.
  const download = page.waitForEvent("download", { timeout: 150_000 });
  await pressChallengeCue(page, panel);
  await page.clock.fastForward(250);
  await download;
  await pollText(page, panel, "Challenge completed!");
  await expect(panel).toContainText("Preview result");
});

test("a traveling merchant offers a real plaza bargain and one attendance reward", async ({
  page,
}) => {
  test.setTimeout(330_000);
  const slot = popupSlotFrom(
    "traveling-merchant",
    Math.floor(Date.UTC(2027, 0, 2) / 1000 / POPUP_SLOT),
  );
  const [x, z] = popupSite(slot).where;
  const stock = popupStock(slot);
  await seedSave(page, { coins: 500 });
  await page.clock.setFixedTime(new Date((popupStart(slot) + 20) * 1000));
  await page.goto(`${LOW}&room=city&at=${x},${z}`);
  const merchant = page.getByRole("status", { name: "Wandering Wardrobe" });
  await expect(merchant).toBeVisible({ timeout: 150_000 });
  await merchant.getByRole("button", { name: "Meet merchant" }).click();
  await expect(merchant.getByRole("button", { name: "Joined" })).toBeDisabled();
  await merchant.getByRole("button", { name: "Buy find" }).click();
  await expect(merchant).toHaveCount(0);
  await expect
    .poll(async () => (await readSave(page)).coins)
    .toBe(500 - stock.price);
  await expect
    .poll(async () => (await readSave(page)).progression?.xp?.hustle)
    .toBeGreaterThanOrEqual(20);
});
