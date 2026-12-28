// Playwright end-to-end tests for 13+ and 18+ age-gated content and needs.
import { expect, test } from "@playwright/test";
import { DEALER_AT } from "../src/game/city/events/dealer.ts";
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
  walkToGasCounter,
} from "./client-helpers.ts";
import { recordTestMap } from "./test-map.ts";

// on main, record which files each test loads (scripts/select-tests.ts)
recordTestMap(test);

test.beforeEach(async ({ page }) => {
  await skipOnboarding(page);
});

test("the 18+ lounge stays shut without the age check", async ({ page }) => {
  await page.goto(`${STILL}&room=green-haze&time=12:00&date=2026-12-23`);
  await expect(roomTitle(page)).toHaveText("Downtown", { timeout: 150_000 });
});

test("Green Haze (18+, dev flag): a joint and shroom tea land after their onset and show in her body", async ({
  page,
}) => {
  test.setTimeout(330_000);
  const errors = collectErrors(page);
  await page.goto(
    `${STILL}&room=green-haze&time=12:00&date=2026-12-23&adult=1&debug=1`,
  );
  await expect(roomTitle(page)).toHaveText("Green Haze", { timeout: 150_000 });
  const canvas = canvasOf(page);
  await expect
    .poll(async () => Number(await canvas.getAttribute("data-calls")), {
      timeout: 120_000,
    })
    .toBeGreaterThan(15);
  expect(Number(await canvas.getAttribute("data-calls"))).toBeLessThan(250);
  await page.getByRole("button", { name: "Light a joint" }).click();
  await page.getByRole("button", { name: "Sip shroom tea" }).click();
  await expect(canvas).toHaveAttribute("data-doses", "2");
  // nothing yet: both take minutes to come on (game/effects/substances.ts)
  await expect(canvas).toHaveAttribute("data-under", "");
  // four minutes on, the tea is at its peak and the joint past its own
  const later = page.getByRole("button", { name: "Debug: a minute later" });
  for (let i = 0; i < 4; i++) await later.click();
  await expect
    .poll(async () => Number(await canvas.getAttribute("data-high")))
    .toBeGreaterThan(0.2);
  await expect
    .poll(async () => Number(await canvas.getAttribute("data-trip")))
    .toBeGreaterThan(0.3);
  await expect(canvas).toHaveAttribute("data-under", "trip");
  expect(errors).toEqual([]);
});

test("Green Haze (18+, dev flag): the dispensary fills the pouch, using it takes a dose, and the pouch survives a reload", async ({
  page,
}) => {
  test.setTimeout(330_000);
  const errors = collectErrors(page);
  await page.goto(
    `${STILL}&room=green-haze&time=12:00&date=2026-12-23&adult=1&debug=1`,
  );
  await expect(roomTitle(page)).toHaveText("Green Haze", { timeout: 150_000 });
  const canvas = canvasOf(page);
  await expect(canvas).toHaveAttribute("data-frames", "10", {
    timeout: 150_000,
  });
  const shop = page.getByRole("region", { name: "Dispensary" });
  await shop.getByRole("button", { name: "Buy Sativa joint" }).click();
  await expect(shop).toContainText("90 coins");
  await expect(page.getByRole("button", { name: "Pouch (1)" })).toBeVisible();
  // the free menu stays
  await expect(
    page.getByRole("button", { name: "Light a joint" }),
  ).toBeVisible();
  // the pouch is saved: it is still there after a reload
  await page.reload();
  await expect(roomTitle(page)).toHaveText("Green Haze", { timeout: 150_000 });
  await page.getByRole("button", { name: "Pouch (1)" }).click();
  await page.getByRole("button", { name: "Use Sativa joint" }).click();
  await expect(canvas).toHaveAttribute("data-doses", "1");
  // the last generic item is gone, and with it the pouch
  await expect(page.getByRole("region", { name: "Pouch" })).toHaveCount(0);
  await shop.getByText("Named strains", { exact: true }).click();
  await shop.getByRole("button", { name: "Buy Mango Mosaic joint" }).click();
  await expect(page.getByRole("button", { name: "Pouch (1)" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Pouch" })).toContainText(
    "Strain collection (1/4)",
  );
  await page.getByRole("button", { name: "Use Mango Mosaic joint" }).click();
  await expect(page.getByRole("button", { name: "Pouch (0)" })).toBeVisible();
  await page.reload();
  await expect(roomTitle(page)).toHaveText("Green Haze", { timeout: 150_000 });
  await page.getByRole("button", { name: "Pouch (0)" }).click();
  await expect(page.getByRole("region", { name: "Pouch" })).toContainText(
    "Mango Mosaic",
  );
  expect(errors).toEqual([]);
});

test("a gas-station counter sells hemp to an 18+ player into the pouch", async ({
  page,
}) => {
  test.setTimeout(330_000);
  const errors = collectErrors(page);
  await page.goto(`${LOW}&room=city&adult=1`);
  const canvas = canvasOf(page);
  await expect(canvas).toHaveAttribute("data-frames", "10", {
    timeout: 240_000,
  });
  await expect(canvas).toHaveAttribute("data-player-x", /-?\d/);
  const name = await walkToGasCounter(page);
  const counter = page.getByRole("region", { name: `${name} counter` });
  await counter.getByRole("button", { name: "Buy Hemp joint" }).click();
  await expect(page.getByRole("button", { name: "Pouch (1)" })).toBeVisible();
  expect(errors).toEqual([]);
});

test("at 13+ a gas-station counter is closed and a pouch in the save is hidden, not lost", async ({
  page,
}) => {
  test.setTimeout(330_000);
  const errors = collectErrors(page);
  await seedSave(page, {
    inventory: { "joint-sativa": 2 },
    strainCollection: ["mango-mosaic"],
  });
  await page.goto(`${LOW}&room=city`);
  const canvas = canvasOf(page);
  await expect(canvas).toHaveAttribute("data-frames", "10", {
    timeout: 240_000,
  });
  await expect(canvas).toHaveAttribute("data-player-x", /-?\d/);
  const name = await walkToGasCounter(page);
  await expect(
    page.getByRole("region", { name: `${name} counter` }),
  ).toHaveCount(0);
  await expect(page.getByRole("region", { name: "Pouch" })).toHaveCount(0);
  const saved: unknown = await page.evaluate((): unknown =>
    JSON.parse(localStorage.getItem("daydaze-save-v1") ?? "{}"),
  );
  expect(saved).toMatchObject({
    inventory: { "joint-sativa": 2 },
    strainCollection: ["mango-mosaic"],
  });
  expect(errors).toEqual([]);
});

// Stand beside Dex on the sidewalk: teleporting onto DEALER_AT puts the
// player inside her NPC solid (0.35 + 0.35 m), pushing x by 0.7 m.
const DEALER_STAND_AT = [DEALER_AT[0], DEALER_AT[1] + 1.5] as const;

test("the street dealer sells to an 18+ player into the pouch", async ({
  page,
}) => {
  test.setTimeout(330_000);
  const errors = collectErrors(page);
  await page.goto(`${LOW}&room=city&adult=1`);
  const canvas = canvasOf(page);
  await expect(canvas).toHaveAttribute("data-frames", "10", {
    timeout: 240_000,
  });
  await expect(canvas).toHaveAttribute("data-player-x", /-?\d/);
  await placeInCity(page, DEALER_STAND_AT);
  const shop = page.getByRole("region", { name: "Street dealer" });
  // a few strains a day: some of the day's four, whichever they are
  await expect(shop.getByRole("button", { name: /^Buy / })).toHaveCount(4);
  await shop.getByRole("button", { name: /^Buy / }).first().click();
  await expect(page.getByRole("button", { name: "Pouch (1)" })).toBeVisible();
  expect(errors).toEqual([]);
});

test("at 13+ the street dealer's corner has no shop", async ({ page }) => {
  test.setTimeout(330_000);
  const errors = collectErrors(page);
  await page.goto(`${LOW}&room=city`);
  const canvas = canvasOf(page);
  await expect(canvas).toHaveAttribute("data-frames", "10", {
    timeout: 240_000,
  });
  await expect(canvas).toHaveAttribute("data-player-x", /-?\d/);
  await placeInCity(page, DEALER_STAND_AT);
  await expect(page.getByRole("region", { name: "Street dealer" })).toHaveCount(
    0,
  );
  expect(errors).toEqual([]);
});

test("Green Haze (18+, dev flag): a tab comes on slowly, then she's up and exploring", async ({
  page,
}) => {
  test.setTimeout(330_000);
  const errors = collectErrors(page);
  await page.goto(
    `${STILL}&room=green-haze&time=12:00&date=2026-12-23&adult=1&debug=1`,
  );
  await expect(roomTitle(page)).toHaveText("Green Haze", { timeout: 150_000 });
  const canvas = canvasOf(page);
  await expect
    .poll(async () => Number(await canvas.getAttribute("data-calls")), {
      timeout: 120_000,
    })
    .toBeGreaterThan(15);
  await page.getByRole("button", { name: "Drop a tab" }).click();
  await expect(canvas).toHaveAttribute("data-doses", "1");
  // a tab takes its time: nothing yet (game/effects/substances.ts)
  await expect(canvas).toHaveAttribute("data-under", "");
  // five minutes on, past the 298 s the peak starts
  const later = page.getByRole("button", { name: "Debug: a minute later" });
  for (let i = 0; i < 5; i++) await later.click();
  await expect
    .poll(async () => Number(await canvas.getAttribute("data-acid")))
    .toBeGreaterThan(0.5);
  await expect(canvas).toHaveAttribute("data-under", "acid");
  expect(errors).toEqual([]);
});

test("Green Haze (18+, dev flag): a molly comes on after a while, then she's glowing and dancing", async ({
  page,
}) => {
  test.setTimeout(330_000);
  const errors = collectErrors(page);
  await page.goto(
    `${STILL}&room=green-haze&time=12:00&date=2026-12-23&adult=1&debug=1`,
  );
  await expect(roomTitle(page)).toHaveText("Green Haze", { timeout: 150_000 });
  const canvas = canvasOf(page);
  await expect
    .poll(async () => Number(await canvas.getAttribute("data-calls")), {
      timeout: 120_000,
    })
    .toBeGreaterThan(15);
  await page.getByRole("button", { name: "Pop a molly" }).click();
  await expect(canvas).toHaveAttribute("data-doses", "1");
  // a pill takes its time: nothing yet (game/effects/substances.ts)
  await expect(canvas).toHaveAttribute("data-under", "");
  // four minutes on, past the 234 s the peak starts
  const later = page.getByRole("button", { name: "Debug: a minute later" });
  for (let i = 0; i < 4; i++) await later.click();
  await expect
    .poll(async () => Number(await canvas.getAttribute("data-molly")))
    .toBeGreaterThan(0.5);
  await expect(canvas).toHaveAttribute("data-under", "molly");
  expect(errors).toEqual([]);
});

test("Green Haze (18+, dev flag): a line hits fast, then she's up and talking", async ({
  page,
}) => {
  test.setTimeout(330_000);
  const errors = collectErrors(page);
  await page.goto(
    `${STILL}&room=green-haze&time=12:00&date=2026-12-23&adult=1&debug=1`,
  );
  await expect(roomTitle(page)).toHaveText("Green Haze", { timeout: 150_000 });
  const canvas = canvasOf(page);
  await expect
    .poll(async () => Number(await canvas.getAttribute("data-calls")), {
      timeout: 120_000,
    })
    .toBeGreaterThan(15);
  await page.getByRole("button", { name: "Do a line" }).click();
  await expect(canvas).toHaveAttribute("data-doses", "1");
  // it takes a minute to land: nothing yet (game/effects/substances.ts)
  await expect(canvas).toHaveAttribute("data-under", "");
  // two minutes on: past the 102 s the peak starts, well before the 183 s it
  // ends (a third click would risk the comedown on a slow runner)
  const later = page.getByRole("button", { name: "Debug: a minute later" });
  for (let i = 0; i < 2; i++) await later.click();
  await expect
    .poll(async () => Number(await canvas.getAttribute("data-cocaine")))
    .toBeGreaterThan(0.5);
  await expect(canvas).toHaveAttribute("data-under", "cocaine");
  expect(errors).toEqual([]);
});

test("private home grow garden plants, waters, harvests and persists only for adults", async ({
  page,
}) => {
  test.setTimeout(360_000);
  const errors = collectErrors(page);
  const then = Date.now() - 100_000;
  await seedSave(page, {
    coins: 100,
    grow: [
      null,
      {
        strain: "indica",
        plantedAt: then,
        firstWaterAt: then,
        wateredAt: then,
      },
    ],
  });
  await page.goto(`${LOW}&room=apartment`);
  await expect(roomTitle(page)).toHaveText("Your apartment", {
    timeout: 150_000,
  });
  const grow = page.getByRole("button", { name: "Grow garden", exact: true });
  await expect(
    page.getByRole("region", { name: "Decorate your apartment" }),
  ).toBeVisible();
  await expect(grow).toHaveCount(0);
  await page.goto(`${LOW}&room=apartment&adult=1`);
  await grow.click();
  const station = page.getByRole("region", { name: "Home grow garden" });
  // Queue a wallet change immediately before a grow action reaches App.
  const changeWallet = (coins: number, queued: boolean) =>
    page.evaluate(
      async ({ coins, queued }) => {
        const source = "/src/client/inventory/pouchDesk.ts";
        type DeskModule = typeof import("../src/client/inventory/pouchDesk.ts");
        const mod: unknown = await import(/* @vite-ignore */ source);
        const isDesk = (value: unknown): value is DeskModule =>
          typeof value === "object" && value !== null && "pouchDesk" in value;
        if (!isDesk(mod)) throw new Error("Missing pouch module");
        const { pouchDesk } = mod;
        const { commit, commitGrow, inventory, strainCollection, giftDay } =
          pouchDesk.get();
        if (!commit || !commitGrow) throw new Error("Missing save callbacks");
        if (!queued) {
          commit({ inventory, strainCollection, giftDay, coins });
          return;
        }
        pouchDesk.set({
          commitGrow: (change) => {
            pouchDesk.set({ commitGrow });
            commit({ inventory, strainCollection, giftDay, coins });
            return commitGrow(change);
          },
        });
      },
      { coins, queued },
    );
  const plant = station.getByRole("button", { name: "Plant hybrid in pot 1" });
  // Reproduce a different tab writing storage before this action persists.
  // Writing directly in the page avoids delivering the storage event early.
  await page.evaluate(async (key) => {
    const source = "/src/client/inventory/pouchDesk.ts";
    type DeskModule = typeof import("../src/client/inventory/pouchDesk.ts");
    const mod: unknown = await import(/* @vite-ignore */ source);
    const isDesk = (value: unknown): value is DeskModule =>
      typeof value === "object" && value !== null && "pouchDesk" in value;
    if (!isDesk(mod)) throw new Error("Missing pouch desk");
    const { pouchDesk } = mod;
    const { commitGrow } = pouchDesk.get();
    if (!commitGrow) throw new Error("Missing save callback");
    pouchDesk.set({
      commitGrow: (change) => {
        pouchDesk.set({ commitGrow });
        const stored: unknown = JSON.parse(localStorage.getItem(key) ?? "{}");
        if (typeof stored !== "object" || stored === null)
          throw new Error("Missing save");
        localStorage.setItem(key, JSON.stringify({ ...stored, coins: 99 }));
        return commitGrow(change);
      },
    });
  }, SAVE);
  await plant.click();
  await expect(station.getByRole("status")).toHaveText(
    "Could not complete that action.",
  );
  await expect(plant).toBeEnabled();
  await expect.poll(async () => (await readSave(page)).coins).toBe(99);
  expect((await readSave(page)).grow?.[0]).toBeNull();
  // A concurrent debit must leave the pot empty and report failure.
  await changeWallet(7, true);
  await plant.click();
  await expect(station.getByRole("status")).toHaveText(
    "Could not complete that action.",
  );
  await expect(plant).toBeDisabled();
  await expect.poll(async () => (await readSave(page)).coins).toBe(7);
  expect((await readSave(page)).grow?.[0]).toBeNull();
  // A concurrent credit must survive a successful seed purchase.
  await changeWallet(100, false);
  await expect(plant).toBeEnabled();
  await changeWallet(105, true);
  await plant.click();
  await station.getByRole("button", { name: "Water pot 1" }).click();
  await station.getByRole("button", { name: "Harvest pot 2" }).click();
  await expect
    .poll(async () => (await readSave(page)).inventory?.["joint-indica"])
    .toBe(2);
  const saved = await readSave(page);
  expect(saved.grow?.[1]).toBeNull();
  expect(saved.grow?.[0]?.firstWaterAt).toBeGreaterThan(0);
  expect(saved.coins).toBe(97);
  await page.reload();
  await grow.click();
  await expect(
    station.getByRole("button", { name: "Plant indica in pot 2" }),
  ).toBeVisible();
  await expect(
    station.getByRole("button", { name: "Plant hybrid in pot 1" }),
  ).toHaveCount(0);
  await expect
    .poll(async () => (await readSave(page)).inventory?.["joint-indica"])
    .toBe(2);
  // The dev scene must contain the station at home and remove it on a visit.
  const waitForPot = (present: boolean) =>
    page.waitForFunction(
      (expected) => {
        const probe: unknown = Reflect.get(window, "__dd");
        if (typeof probe !== "object" || !probe) return false;
        const scene: unknown = Reflect.get(probe, "scene");
        if (typeof scene !== "object" || !scene) return false;
        const getObject: unknown = Reflect.get(scene, "getObjectByName");
        if (typeof getObject !== "function") return false;
        return (
          Boolean(Reflect.apply(getObject, scene, ["home-grow-pot-1"])) ===
          expected
        );
      },
      present,
      { timeout: 150_000 },
    );
  await waitForPot(true);
  await page.evaluate(async () => {
    const source = "/src/client/net/home.ts";
    const mod: unknown = await import(/* @vite-ignore */ source);
    if (typeof mod !== "object" || !mod) throw new Error("Missing home module");
    const visit: unknown = Reflect.get(mod, "visitFriend");
    if (typeof visit !== "function") throw new Error("Missing visitFriend");
    Reflect.apply(visit, undefined, [
      { id: "u_" + "a".repeat(20), name: "Vela" },
    ]);
  });
  await expect(roomTitle(page)).toHaveText("Vela's apartment");
  await expect(grow).toHaveCount(0);
  await expect(station).toHaveCount(0);
  await waitForPot(false);
  const attempted: unknown = await page.evaluate(async () => {
    const source = "/src/client/inventory/pouchDesk.ts";
    const mod: unknown = await import(/* @vite-ignore */ source);
    if (typeof mod !== "object" || !mod)
      throw new Error("Missing pouch module");
    const tend: unknown = Reflect.get(mod, "tendGrow");
    if (typeof tend !== "function") throw new Error("Missing tendGrow");
    const result: unknown = await Reflect.apply(tend, undefined, [
      { kind: "plant", plot: 1, strain: "hybrid" },
    ]);
    if (typeof result !== "boolean") throw new Error("Invalid grow result");
    return result;
  });
  expect(attempted).toBe(false);
  const afterVisit = await readSave(page);
  expect(afterVisit.grow).toEqual(saved.grow);
  expect(afterVisit.coins).toBe(saved.coins);
  expect(errors).toEqual([]);
});

// No page.screenshot here: the first capture after each page.clock.pauseAt takes
// 30-60 s on an idle runner and 3x that under shard load, which blew the test
// timeout (#1141). The layout is asserted with toBeInViewport instead.
test("weed munchies: delivered food and water relieve needs only at 18+", async ({
  page,
}) => {
  test.setTimeout(420_000);
  const errors = collectErrors(page);
  await page.clock.install();
  // Advance the existing dev modules, without waiting through a whole joint.
  const call = async (
    source: string,
    name: string,
    args: readonly unknown[],
  ) => {
    await page.evaluate(
      async ({ source, name, args }) => {
        const mod: unknown = await import(/* @vite-ignore */ source);
        if (typeof mod !== "object" || mod === null)
          throw new Error("Missing module");
        const fn: unknown = Reflect.get(mod, name);
        if (typeof fn !== "function") throw new Error(`Missing ${name}`);
        Reflect.apply(fn, undefined, args);
      },
      { source, name, args },
    );
  };
  const high = "/src/client/effects/high.ts";
  const food = "/src/client/food/store.ts";
  await page.goto(`${VELVET}&adult=1`, {
    waitUntil: "domcontentloaded",
    timeout: 90_000,
  });
  await expect(canvasOf(page)).toHaveAttribute(
    "data-frames",
    /^(?:[1-9]\d{1,}|10)$/,
    { timeout: 150_000 },
  );
  await call(high, "take", ["joint"]);
  await call(high, "ageHigh", [110]);
  await call(food, "tickNeeds", [90]);
  const needs = page.getByRole("region", { name: "Food and water needs" });
  await expect(needs).toBeVisible();
  await expect(needs.getByRole("meter", { name: "Hunger" })).toHaveAttribute(
    "value",
    /0\.[3-9]/,
  );
  const hunger = needs.getByRole("meter", { name: "Hunger" });
  const initialHunger = Number(await hunger.getAttribute("value"));
  await expect
    .poll(async () => Number(await hunger.getAttribute("value")))
    .toBeGreaterThan(initialHunger);
  // Freeze time, then resume it for the lazy-loaded dialog.
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 5000));
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(needs).toBeInViewport();
  await page.clock.resume();
  await (await fromMenu(page, "Plate Rush")).click();
  const app = page.getByRole("dialog", { name: "Plate Rush" });
  await app.getByRole("button", { name: /Point and Eat Kitchen/ }).click();
  await app
    .getByRole("button", {
      name: "Order Adobo rice bowl from Point and Eat Kitchen",
    })
    .click();
  await page.keyboard.press("Escape");
  // Delivery is complete; freeze announcements through the remaining checks.
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 5000));
  await call(food, "tickDeliveries", [Date.now() + 120_000]);
  const held = page.getByRole("region", { name: "Held food" });
  await page.setViewportSize({ width: 568, height: 320 });
  await expect(page.locator(".food-tray")).toBeInViewport({ ratio: 1 });
  const courier = page
    .getByRole("status")
    .filter({ hasText: "The courier dropped off Adobo rice bowl." });
  // Renew the same message before inspecting the small-screen stack.
  await call(food, "showToast", ["The courier dropped off Adobo rice bowl."]);
  await courier.scrollIntoViewIfNeeded();
  await expect(courier).toBeInViewport({ ratio: 1 });
  await needs.scrollIntoViewIfNeeded();
  // Scrolling can leave a fraction of a border pixel outside the clipped tray.
  await expect(needs).toBeInViewport({ ratio: 0.99 });
  await held.getByRole("button", { name: "Eat it" }).scrollIntoViewIfNeeded();
  await expect(held.getByRole("button", { name: "Eat it" })).toBeInViewport({
    ratio: 1,
  });
  await held.getByRole("button", { name: "Eat it" }).click();
  await expect(
    page
      .getByRole("status")
      .filter({ hasText: "That snack really hit the spot." }),
  ).toBeVisible();
  await expect
    .poll(async () =>
      Number(
        await needs
          .getByRole("meter", { name: "Hunger" })
          .getAttribute("value"),
      ),
    )
    .toBeLessThan(0.1);
  await call(food, "holdItem", [
    { id: "test-water", name: "Water", price: 0, kind: "drink" },
  ]);
  await page.getByRole("button", { name: "Sip it", exact: true }).click();
  await expect(
    page
      .getByRole("status")
      .filter({ hasText: "A cool drink feels extra refreshing." }),
  ).toBeVisible();
  await expect(needs).toHaveCount(0);
  await call(food, "showToast", ["A cool drink feels extra refreshing."]);
  await page.clock.fastForward(3000);
  await call(food, "showToast", ["A cool drink feels extra refreshing."]);
  await page.clock.fastForward(2000);
  await expect(
    page
      .getByRole("status")
      .filter({ hasText: "A cool drink feels extra refreshing." }),
  ).toBeVisible();
  await page.clock.fastForward(2100);
  await expect(
    page
      .getByRole("status")
      .filter({ hasText: "A cool drink feels extra refreshing." }),
  ).toHaveCount(0);
  await page.clock.resume();
  expect(errors).toEqual([]);
});

test("weed munchies: joint does not raise needs at 13+", async ({ page }) => {
  test.setTimeout(240_000);
  const errors = collectErrors(page);
  const call = async (
    source: string,
    name: string,
    args: readonly unknown[],
  ) => {
    await page.evaluate(
      async ({ source, name, args }) => {
        const mod: unknown = await import(/* @vite-ignore */ source);
        if (typeof mod !== "object" || mod === null)
          throw new Error("Missing module");
        const fn: unknown = Reflect.get(mod, name);
        if (typeof fn !== "function") throw new Error(`Missing ${name}`);
        Reflect.apply(fn, undefined, args);
      },
      { source, name, args },
    );
  };
  const high = "/src/client/effects/high.ts";
  const food = "/src/client/food/store.ts";
  await page.goto(VELVET, {
    waitUntil: "domcontentloaded",
    timeout: 90_000,
  });
  await expect(canvasOf(page)).toHaveAttribute(
    "data-frames",
    /^(?:[1-9]\d{1,}|10)$/,
    { timeout: 150_000 },
  );
  await expect(roomTitle(page)).toHaveText("The Velvet Room");
  await call(high, "take", ["joint"]);
  await call(high, "ageHigh", [110]);
  await call(food, "tickNeeds", [90]);
  const needs = page.getByRole("region", { name: "Food and water needs" });
  await expect(needs).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("hunger and thirst at 13+: a gentle HUD that a snack and a drink clear", async ({
  page,
}) => {
  test.setTimeout(240_000);
  const errors = collectErrors(page);
  const food = "/src/client/food/store.ts";
  await page.goto(VELVET);
  await expect(canvasOf(page)).toHaveAttribute(
    "data-frames",
    /^(?:[1-9]\d{1,}|10)$/,
  );
  const needs = page.getByRole("region", { name: "Food and water needs" });
  await expect(needs).toHaveCount(0);
  const call = (name: string, args: readonly unknown[]) =>
    page.evaluate(
      async ({ food, name, args }) => {
        const mod: unknown = await import(/* @vite-ignore */ food);
        const fn: unknown =
          typeof mod === "object" && mod !== null
            ? Reflect.get(mod, name)
            : undefined;
        if (typeof fn !== "function") throw new Error(`Missing ${name}`);
        Reflect.apply(fn, undefined, args);
      },
      { food, name, args },
    );
  await call("tickNeeds", [1800]);
  await expect(needs).toContainText("Hungry and thirsty");
  // Hidden in the dressing room, visible again once it closes.
  await page.getByRole("button", { name: "Dressing room" }).click();
  await expect(needs).toBeHidden();
  await page.getByRole("button", { name: "Close dressing room" }).click();
  await expect(needs).toBeVisible();
  // Closing dismisses the card until needs clear and build back up.
  await needs
    .getByRole("button", { name: "Close food and water needs" })
    .click();
  await expect(needs).toHaveCount(0);
  await call("tickNeeds", [60]);
  await expect(needs).toHaveCount(0);
  await call("consumeFood", ["food"]);
  await call("consumeFood", ["drink"]);
  await expect(
    page.getByRole("status").filter({ hasText: /exactly what you needed/ }),
  ).toBeVisible();
  await call("tickNeeds", [1800]);
  await expect(needs).toContainText("Hungry and thirsty");
  await call("consumeFood", ["food"]);
  await call("consumeFood", ["drink"]);
  await expect(needs).toHaveCount(0);
  await expect(
    page.getByRole("status").filter({ hasText: /exactly what you needed/ }),
  ).toBeVisible();
  expect(errors).toEqual([]);
});

test("13+ bars serve mocktails: no drink button, no buzz", async ({ page }) => {
  test.setTimeout(330_000);
  await page.goto(`${LOW}&room=tiki-bar`);
  await expect(roomTitle(page)).toHaveText("The Coconut Grove", {
    timeout: 150_000,
  });
  await expect(page.getByRole("button", { name: "Have a drink" })).toHaveCount(
    0,
  );
  await page.getByRole("button", { name: "Have a mocktail" }).click();
  await expect(canvasOf(page)).toHaveAttribute("data-buzz", "0.00");
  await expect(
    page.getByText(/cocktail|(?<!port-)wine|beer|vodka/i),
  ).toHaveCount(0);
});
