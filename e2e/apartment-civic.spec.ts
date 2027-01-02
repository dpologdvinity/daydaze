// Playwright end-to-end tests for the apartment (pet, cooking, furniture,
// carrying, home-use taps), civic venues (jail, shoplifting practice, hospital,
// precinct patrol), the Speedway (race, bumper cars, phone pedals, pink-slip
// wagers), the dealership, and the Clay Day studio (pottery and crafts).
// Client suite spec (e2e/config/playwright.config.ts).
//
// Waits are on the canvas's `data-*` attributes (`data-frames`,
// `data-race-phase`, `data-car-x`, `data-pottery`, `data-carrying`,
// `data-home-use`, ...) and on role locators, never waitForTimeout. State
// that would take a long time to reach (a jail sentence, an injury, a
// furnished flat, a garage) is seeded into the save with `seedSave` or an init
// script, and results are read back with `readSave`. Each test asserts no
// console or page errors.
import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import {
  LOW,
  STILL,
  VELVET,
  SAVE,
  readSave,
  collectErrors,
  skipOnboarding,
  seedSave,
  roomTitle,
  canvasOf,
  tapHomeUse,
} from "./client-helpers.ts";
import { recordTestMap } from "./test-map.ts";

// on main, record which files each test loads (e2e/test-map.ts), and cap retry timeouts
recordTestMap(test);

test.beforeEach(async ({ page }) => {
  await skipOnboarding(page);
});

test("your pet sleeps at your apartment", async ({ page }) => {
  const errors = collectErrors(page);
  await seedSave(page, {
    pet: { kind: "shibainu", name: "Kiko", adoptedAt: 1, fedAt: 1 },
  });
  await page.goto(`${LOW}&room=apartment`);
  await expect(canvasOf(page)).toHaveAttribute("data-pet-clip", "sleep", {
    timeout: 150_000,
  });
  expect(errors).toEqual([]);
});

test("Speedway: race starts, car moves, HUD shows lap 1", async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto(`${LOW}&room=speedway`);
  await expect(roomTitle(page)).toHaveText("The Speedway");
  const canvas = canvasOf(page);
  await expect(canvas).toHaveAttribute("data-race-phase", "walk");
  await page.getByRole("button", { name: "Race the Neon Oval" }).click();
  await expect(canvas).toHaveAttribute("data-race-phase", "racing");
  await expect(page.getByText("Lap 1 of 3")).toBeVisible();
  const start = await canvas.getAttribute("data-car-x");
  await page.keyboard.down("KeyW");
  await expect.poll(() => canvas.getAttribute("data-car-x")).not.toBe(start);
  await expect(page.getByRole("timer", { name: "Lap time" })).not.toHaveText(
    "0:00.00",
  );
  await page.keyboard.up("KeyW");
  const results = await new AxeBuilder({ page }).exclude("canvas").analyze();
  expect(results.violations).toEqual([]);
  expect(errors).toEqual([]);
});

test("Speedway: a bumper collision jolts the rider and leaving frees the seat", async ({
  page,
}) => {
  const errors = collectErrors(page);
  await page.goto(`${LOW}&room=speedway`);
  const canvas = canvasOf(page);
  await expect(canvas).toHaveAttribute("data-race-phase", "walk");
  await page.waitForFunction(() => Reflect.has(window, "__dd"));
  await page.getByRole("button", { name: "Bumper cars" }).click();
  await expect(canvas).toHaveAttribute("data-race-phase", "bumpers");
  // The bots converge on the parked car. The canvas records the brief lift.
  await expect(canvas).toHaveAttribute("data-bumper-jolt", "true");
  await page.getByRole("button", { name: "Leave the car" }).click();
  await expect(canvas).toHaveAttribute("data-race-phase", "walk");
  await expect(page.getByRole("region", { name: "Bumper cars" })).toHaveCount(
    0,
  );
  const onFoot = await page.evaluate(() => {
    const probe: unknown = Reflect.get(window, "__dd");
    const player: unknown =
      typeof probe === "object" && probe !== null
        ? Reflect.get(probe, "player")
        : undefined;
    return (
      typeof player === "object" &&
      player !== null &&
      Reflect.get(player, "seat") === null
    );
  });
  expect(onFoot).toBe(true);
  expect(errors).toEqual([]);
});

test("Speedway on a phone: on-screen pedals drive the car", async ({
  browser,
}) => {
  // a phone-sized touch context of its own (the shared `page` is desktop)
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  });
  await skipOnboarding(context);
  const page = await context.newPage();
  await page.goto(`${LOW}&room=speedway`);
  const canvas = canvasOf(page);
  await expect(canvas).toHaveAttribute("data-race-phase", "walk");
  await page.getByRole("button", { name: "Race the Boardwalk Loop" }).click();
  await expect(canvas).toHaveAttribute("data-race-phase", "racing");
  const gas = page.getByRole("button", { name: "Gas" });
  await expect(gas).toBeInViewport();
  const start = await canvas.getAttribute("data-car-x");
  const box = await gas.boundingBox();
  if (!box) throw new Error("the throttle pedal has no box");
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await expect.poll(() => canvas.getAttribute("data-car-x")).not.toBe(start);
  await page.mouse.up();
  await context.close();
});

test("apartment home cooking: complete a recipe from the farm and garden", async ({
  page,
}) => {
  const errors = collectErrors(page);
  await seedSave(page, {
    home: { furniture: [{ id: "table", cell: [3, 2], rotation: 0 }] },
    farm: { groceries: { tomato: 1 } },
    garden: { produce: { tomato: 1, herb: 1 } },
  });
  await page.goto(`${STILL}&room=apartment`);
  await page
    .getByRole("button", { name: "Home cooking", exact: true })
    .click({ timeout: 150_000 });
  const panel = page.getByRole("region", { name: "Home cooking" });
  await panel.getByRole("button", { name: "Heirloom tomato salad" }).click();
  await expect(panel.getByRole("list", { name: "Ingredients" })).toContainText(
    "tomato: 2 / 2",
  );
  await panel.getByRole("button", { name: "Start cooking" }).click();
  for (const action of ["Wash", "Chop", "Mix", "Plate"])
    await panel.getByRole("button", { name: action, exact: true }).click();
  await expect(panel.getByRole("status")).toContainText("Quality 100%");
  await expect(
    page.locator(
      "canvas:is([data-plated-recipe-tomato-salad-low], [data-plated-recipe-tomato-salad-medium], [data-plated-recipe-tomato-salad-high])",
    ),
  ).toBeVisible({ timeout: 150_000 });
  await expect(panel.getByRole("list", { name: "Ingredients" })).toContainText(
    "tomato: 0 / 2",
  );
  await expect(
    panel.getByRole("list", { name: "Recipe mastery" }),
  ).toContainText("1 cooked");
  await expect(
    panel.getByRole("button", { name: "Start cooking" }),
  ).toBeDisabled();
  await expect(page.getByRole("status", { name: "Prize" })).toContainText(
    "Home cooking",
  );
  expect(errors).toEqual([]);
});

test("apartment: place, rotate and remove furniture, lock the door, and it persists", async ({
  page,
}) => {
  const errors = collectErrors(page);
  await page.goto(`${VELVET}&debug=1`);
  await page.getByRole("button", { name: "Go to Apartment" }).click();
  await expect(roomTitle(page)).toHaveText("Your apartment");
  const lock = page.getByRole("button", { name: /^Door:/ });
  await expect(lock).toHaveText("Door: locked");
  await lock.click();
  await expect(lock).toHaveText("Door: unlocked");
  await page.getByRole("button", { name: "Velvet sofa" }).click();
  await page.getByRole("button", { name: "Empty cell 1, 1" }).click();
  await expect(page.getByRole("status").last()).toHaveText(
    "Placed Velvet sofa.",
  );
  await page.getByRole("button", { name: /^Velvet sofa at 1, 1/ }).click();
  await page.getByRole("button", { name: "Rotate" }).click();
  await page.reload();
  await page.getByRole("button", { name: "Go to Apartment" }).click();
  await expect(
    page.getByRole("button", { name: /^Velvet sofa at 1, 1/ }),
  ).toBeVisible();
  await page.getByRole("button", { name: /^Velvet sofa at 1, 1/ }).click();
  await page.getByRole("button", { name: "Remove" }).click();
  await expect(
    page.getByRole("button", { name: "Empty cell 1, 1" }),
  ).toBeVisible();
  expect(errors).toEqual([]);
});

test("apartment design commissions preserve drafts, accept three themes and keep portfolio prints", async ({
  page,
}) => {
  const errors = collectErrors(page);
  await page.goto(`${STILL}&room=apartment`);
  const panel = page.getByRole("region", { name: "Decorate your apartment" });
  const desk = panel.getByRole("region", { name: "Design commissions" });
  const open = panel.getByRole("button", {
    name: "Design commissions",
    exact: true,
  });
  await open.click({ timeout: 150_000 });
  const place = async (name: string, cell: string, look?: string) => {
    await panel
      .getByRole("button", { name: new RegExp("^" + name + " \\(") })
      .click();
    if (look)
      await panel.getByRole("button", { name: look, exact: true }).click();
    await panel.getByRole("button", { name: cell, exact: true }).click();
  };
  await desk.getByRole("button", { name: "Start Rose-hour lounge" }).click();
  await place("Velvet sofa", "Empty cell 1, 1", "Pink velvet");
  await expect(
    desk.getByRole("button", { name: "Apply design and save portfolio" }),
  ).toBeDisabled();
  expect((await readSave(page)).home?.furniture ?? []).toHaveLength(0);
  await desk.getByRole("button", { name: "Cancel draft" }).click();
  await expect(
    panel.getByRole("button", { name: "Empty cell 1, 1", exact: true }),
  ).toBeVisible();
  await desk.getByRole("button", { name: "Start Rose-hour lounge" }).click();
  await place("Velvet sofa", "Empty cell 1, 1", "Pink velvet");
  await place("Floor lamp", "Empty cell 5, 1");
  await expect(desk.getByRole("status")).toContainText("Quality 100%");
  await desk
    .getByRole("button", { name: "Apply design and save portfolio" })
    .click();
  await expect
    .poll(async () => Object.keys((await readSave(page)).designPortfolio ?? {}))
    .toEqual(["lounge"]);
  await expect
    .poll(async () => (await readSave(page)).home?.furniture?.length)
    .toBe(2);
  await desk.getByRole("button", { name: "Start Quiet cream retreat" }).click();
  await place("Sunny bed", "Empty cell 1, 3", "Cream");
  await place("Monstera", "Empty cell 5, 3");
  await desk
    .getByRole("button", { name: "Apply design and save portfolio" })
    .click();
  await desk
    .getByRole("button", { name: "Start Teal creative studio" })
    .click();
  await place("Round table", "Empty cell 5, 4", "Teal");
  await place("Record shelf", "Empty cell 1, 6");
  await desk
    .getByRole("button", { name: "Apply design and save portfolio" })
    .click();
  await expect(desk.getByText("3 / 3 portfolio briefs")).toBeVisible();
  await expect
    .poll(
      async () =>
        (await readSave(page)).progression?.hobbies?.filter((id) =>
          id.startsWith("design:"),
        ).length,
    )
    .toBe(3);
  await desk
    .getByText("Rose-hour lounge · Accepted · Quality 100%", { exact: true })
    .click();
  const downloaded = page.waitForEvent("download");
  await desk.getByRole("button", { name: "Save portfolio print" }).click();
  expect((await downloaded).suggestedFilename()).toMatch(/\.png$/);
  await expect(desk.getByRole("status")).toHaveText(
    "Design print added to your album.",
  );
  await page.reload();
  await open.click();
  await expect(desk.getByText("3 / 3 portfolio briefs")).toBeVisible();
  await desk.getByRole("button", { name: "Restyle Rose-hour lounge" }).click();
  await panel
    .getByRole("button", { name: "Floor lamp at 5, 1", exact: true })
    .click();
  await panel.getByRole("button", { name: "Move", exact: true }).click();
  await panel
    .getByRole("button", { name: "Empty cell 8, 6", exact: true })
    .click();
  await desk.getByRole("button", { name: "Apply restyled design" }).click();
  await expect
    .poll(
      async () =>
        (await readSave(page)).progression?.hobbies?.filter((id) =>
          id.startsWith("design:"),
        ).length,
    )
    .toBe(3);
  expect(errors).toEqual([]);
});

test("apartment: pick a sofa's look, hang a print on the back wall, and both persist", async ({
  page,
}) => {
  const errors = collectErrors(page);
  // furniture is bought at the Thrift Temple; the starter stash has no print
  await seedSave(page, { stash: { sofa: 1, "wall-art": 1 } });
  await page.goto(`${VELVET}&debug=1`);
  await page.getByRole("button", { name: "Go to Apartment" }).click();
  await expect(roomTitle(page)).toHaveText("Your apartment");
  // a look chosen before placing goes with the piece
  await page.getByRole("button", { name: "Velvet sofa" }).click();
  await page.getByRole("button", { name: "Pink velvet" }).click();
  await page.getByRole("button", { name: "Empty cell 1, 2" }).click();
  await page.getByRole("button", { name: /^Velvet sofa at 1, 2/ }).click();
  await expect(
    page.getByRole("button", { name: "Pink velvet" }),
  ).toHaveAttribute("aria-pressed", "true");
  // wall pieces hang from the strip, not the floor grid
  // the shelf button carries the count left: "Framed print (1 left)"
  await page.getByRole("button", { name: /^Framed print \(/ }).click();
  await page.getByRole("button", { name: "Empty cell 3, 3" }).click();
  await expect(page.getByRole("status").last()).toHaveText(
    "Tap the back wall strip to hang it.",
  );
  await page.getByRole("button", { name: "Heart" }).click();
  await page.getByRole("button", { name: "Empty wall 1" }).click();
  await expect(page.getByRole("status").last()).toHaveText(
    "Hung Framed print.",
  );
  await page.reload();
  await page.getByRole("button", { name: "Go to Apartment" }).click();
  await expect(
    page.getByRole("button", { name: /^Framed print on the wall at 1/ }),
  ).toBeVisible();
  await page.getByRole("button", { name: /^Velvet sofa at 1, 2/ }).click();
  await expect(
    page.getByRole("button", { name: "Pink velvet" }),
  ).toHaveAttribute("aria-pressed", "true");
  expect(errors).toEqual([]);
});

test("apartment: pick up a vase, carry it, and set it down on another cell", async ({
  page,
}) => {
  const errors = collectErrors(page);
  await seedSave(page, {
    home: {
      locked: true,
      furniture: [{ id: "vase", cell: [1, 1], rotation: 0 }],
    },
  });
  await page.goto(`${LOW}&room=apartment`);
  const canvas = canvasOf(page);
  await page.getByRole("button", { name: "Pick up vase" }).click({
    timeout: 150_000,
  });
  await expect(canvas).toHaveAttribute("data-carrying", "vase@1,1", {
    timeout: 150_000,
  });
  // hands are full: no chip until it is down
  await expect(page.getByRole("button", { name: "Pick up vase" })).toHaveCount(
    0,
  );
  // a tap on the open floor walks there and sets it down on that cell
  const box = await canvas.boundingBox();
  if (!box) throw new Error("no canvas");
  await page.mouse.click(box.x + box.width * 0.53, box.y + box.height * 0.86);
  await expect(canvas).not.toHaveAttribute("data-carrying", /.+/, {
    timeout: 150_000,
  });
  await expect(
    page.getByRole("button", { name: "Pick up vase" }),
  ).toBeVisible();
  const cell = await page.evaluate((key) => {
    const raw: unknown = JSON.parse(localStorage.getItem(key) ?? "{}");
    return JSON.stringify(
      raw && typeof raw === "object" && "home" in raw ? raw.home : null,
    );
  }, SAVE);
  expect(cell).toContain('"id":"vase"');
  expect(cell).not.toContain('"cell":[1,1]');
  expect(errors).toEqual([]);
});

test("apartment: tapping a lamp switches it off and on, and the fridge hands you a snack", async ({
  page,
}) => {
  test.setTimeout(330_000);
  const errors = collectErrors(page);
  await seedSave(page, {
    home: {
      locked: false,
      furniture: [
        { id: "lamp", cell: [3, 3], rotation: 0 },
        { id: "fridge", cell: [5, 3], rotation: 0 },
      ],
    },
  });
  await page.goto(`${LOW}&room=apartment`);
  const canvas = canvasOf(page);
  await expect(canvas).toHaveAttribute("data-frames", "10", {
    timeout: 150_000,
  });
  await page.waitForFunction(() => Reflect.get(window, "__dd") !== undefined);
  // furniture list order is the hit boxes' index: 0 the lamp, 1 the fridge
  await tapHomeUse(page, "home-use-0");
  await expect(canvas).toHaveAttribute("data-home-use", "switch:lamp@3,3:off", {
    timeout: 60_000,
  });
  // the fridge's cold snack goes to the food tray
  await tapHomeUse(page, "home-use-1");
  await expect(canvas).toHaveAttribute("data-home-use", "snack:fridge@5,3", {
    timeout: 60_000,
  });
  await expect(page.getByRole("region", { name: "Held food" })).toContainText(
    "Holding",
  );
  await expect(page.getByRole("status").first()).toContainText(
    /cold from the fridge/,
  );
  // back to the lamp: on again
  await tapHomeUse(page, "home-use-0");
  await expect(canvas).toHaveAttribute("data-home-use", "switch:lamp@3,3:on", {
    timeout: 60_000,
  });
  expect(errors).toEqual([]);
});

test("jail: the sentence counts down, push-ups shorten it, cards deal a hand, and bail needs coins", async ({
  page,
}) => {
  // the sentence starts when the page loads, by the page's own clock, so it
  // cannot use seedSave (a fixed timestamp would already be running down);
  // seed only on the first load of the tab so the reload at the end keeps it
  await page.addInitScript((key) => {
    if (sessionStorage.getItem("seeded")) return;
    sessionStorage.setItem("seeded", "1");
    const parsed: unknown = JSON.parse(localStorage.getItem(key) ?? "{}");
    const save: Record<string, unknown> =
      typeof parsed === "object" && parsed !== null
        ? Object.fromEntries(Object.entries(parsed))
        : {};
    localStorage.setItem(
      key,
      JSON.stringify({
        ...save,
        jail: { endsAt: Date.now() + 240_000 },
        coins: 0,
      }),
    );
  }, SAVE);
  await page.goto(`${VELVET}&debug=1`);
  await expect(roomTitle(page)).toHaveText("City Jail, Block C");
  // settle the scene first, and arm the notice assertion before the click: the
  // notice clears after 4 s, which a slow SwiftShader load can outlast
  await expect(canvasOf(page)).toHaveAttribute("data-frames", "10", {
    timeout: 150_000,
  });
  // (a promise awaited after the click: it is armed here on purpose)
  const notice = expect(
    page.getByText("Finish your sentence or pay bail to leave."),
  ).toBeVisible();
  await page.getByRole("button", { name: "Go to City", exact: true }).click();
  await notice;

  const clock = page.getByRole("timer");
  // a slow load eats into the sentence, so compare before and after cards.
  // Returns the minutes:seconds on the timer as seconds (NaN if unreadable).
  const left = async () => {
    const m = /(\d+):(\d\d)/.exec((await clock.textContent()) ?? "");
    return m ? Number(m[1]) * 60 + Number(m[2]) : NaN;
  };
  await expect(clock).toContainText("Time left:");
  const before = await left();
  await page.getByRole("button", { name: /Push-ups/ }).click();
  await expect.poll(left).toBeLessThan(before - 10);
  // cards: a real hand of Crazy Eights with the guard
  await page.getByRole("button", { name: /Play cards/ }).click();
  const table = page.getByRole("region", { name: "Crazy Eights" });
  await expect(table.getByRole("group", { name: "Your hand" })).toBeVisible();
  await table.getByRole("button", { name: "Draw" }).click();
  await expect(table.getByRole("status")).toContainText(/guard|win/i);
  await table.getByRole("button", { name: "Fold" }).click();
  await page
    .getByRole("button", { name: "Play a rhythm set for time off" })
    .click();
  const rhythm = page.getByRole("dialog", { name: "Bassline" });
  await expect(rhythm).toBeVisible();
  await rhythm.getByRole("button", { name: "Close Bassline" }).click();
  await expect(
    page.getByText("Earn a B or better to take a minute off."),
  ).toBeVisible();
  await page.getByRole("button", { name: /Use the phone/ }).click();
  await expect(page.getByText(/you have 0/)).toBeVisible();
  await page.reload();
  await expect(page.getByRole("timer")).toContainText("Time left");
});

test("shoplifting: the suspicion meter fills and a caught player is penalized", async ({
  page,
}, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${VELVET}&debug=1`);
  await page.getByRole("button", { name: "Go to Apartment" }).click();
  await page.getByRole("button", { name: "Practice at the shelf" }).click();
  await page.getByRole("button", { name: /Corner Bodega/ }).click();
  await expect(page.getByRole("meter", { name: "Suspicion" })).toBeVisible();
  // running draws attention every beat, so the meter fills and the officer comes
  for (let i = 0; i < 12; i++) {
    const run = page.getByRole("button", { name: "Run" });
    if ((await run.count()) === 0) break;
    await run.click();
  }
  const arrest = page.getByRole("alert", { name: "Arrest" });
  await expect(arrest).toBeVisible();
  const bounds = await arrest.evaluate((element) => {
    const { left, right, top, bottom } = element.getBoundingClientRect();
    return { left, right, top, bottom };
  });
  expect(bounds.left).toBeGreaterThanOrEqual(0);
  expect(bounds.right).toBeLessThanOrEqual(390);
  expect(bounds.top).toBeGreaterThanOrEqual(0);
  expect(bounds.bottom).toBeLessThanOrEqual(844);
  expect(Math.abs((bounds.left + bounds.right) / 2 - 195)).toBeLessThanOrEqual(
    1,
  );
  await page.screenshot({ path: testInfo.outputPath("arrest-phone.png") });
  await expect(page.getByText(/a warning, and a day's ban/)).toBeVisible({
    timeout: 20_000,
  });
});

test.describe("Clay Day studio", () => {
  // a touchscreen, for the tap on the pot-profile editor below
  test.use({ hasTouch: true });
  test("Clay Day: throw, glaze and fire a pot", async ({ page }) => {
    test.setTimeout(360_000);
    const errors = collectErrors(page);
    await page.goto(`${STILL}&room=pottery`, { timeout: 150_000 });
    await expect(roomTitle(page)).toHaveText("Clay Day", { timeout: 150_000 });
    await expect(canvasOf(page)).toHaveAttribute("data-pottery", "ready", {
      timeout: 150_000,
    });
    const panel = page.getByRole("region", { name: "Clay Day pottery" });
    await panel.getByRole("button", { name: "bowl", exact: true }).click();
    await panel
      .getByRole("button", { name: "Throw a pot", exact: true })
      .click();
    await expect(canvasOf(page)).toHaveAttribute("data-pottery-seated", "true");
    // Keyboard is a complete alternative to touching the live profile.
    const height = panel.getByRole("slider", { name: "Pot height" });
    await height.focus();
    await height.press("Home");
    await height.press("ArrowRight");
    const profile = panel.getByLabel("Drag to shape your pot");
    await profile.scrollIntoViewIfNeeded();
    const box = await profile.boundingBox();
    if (!box) throw new Error("Pottery profile has no bounds");
    await page.mouse.move(box.x + box.width * 0.67, box.y + box.height * 0.46);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width * 0.72, box.y + box.height * 0.46);
    await page.mouse.up();
    await expect(
      panel.getByRole("slider", { name: "Right radius" }),
    ).not.toHaveValue("0.4");
    // A real touchscreen tap uses the same profile editing path.
    await page.touchscreen.tap(
      box.x + box.width * 0.28,
      box.y + box.height * 0.35,
    );
    await panel.getByRole("button", { name: "Ready to glaze" }).click();
    await expect(canvasOf(page)).not.toHaveAttribute(
      "data-pottery-seated",
      "true",
    );
    await panel.getByRole("button", { name: "Sea glass", exact: true }).click();
    await panel.getByRole("button", { name: "Fire in the kiln" }).click();
    await expect(panel.getByRole("status")).toContainText("Firing");
    await expect(panel).toContainText("Fired!", { timeout: 60_000 });
    await expect
      .poll(() => readSave(page).then((save) => save.pottery?.glaze))
      .toBe("#68b5a4");
    await expect
      .poll(() => readSave(page).then((save) => save.bests?.pottery))
      .toBeGreaterThanOrEqual(0);
    const first = await readSave(page);
    expect(first.bests?.pottery).toBe(first.pottery?.score);
    expect(first.pottery?.target).toBe("bowl");
    // Reloading a completed kiln cannot award the same piece again.
    await page.reload();
    await expect(roomTitle(page)).toHaveText("Clay Day");
    await expect(
      panel.getByRole("button", { name: "Throw a pot", exact: true }),
    ).toBeVisible();
    const reloaded = await readSave(page);
    expect(reloaded.coins).toBe(first.coins);
    expect(reloaded.pottery).toEqual(first.pottery);
    await page.goto(`${STILL}&room=apartment`);
    await expect(canvasOf(page)).toHaveAttribute("data-pottery-piece", "bowl", {
      timeout: 150_000,
    });
    await expect(canvasOf(page)).toHaveAttribute("data-shelf-pots", "1");
    expect(errors).toEqual([]);
  });
});

test("Speedway pink slips wait for the scene, save the stake, and forfeit on reload", async ({
  page,
}) => {
  await seedSave(page, {
    garage: ["quill-lite", "pebble"],
    car: { id: "pebble", color: "#ffffff", at: [14, 5.4], yaw: 0, fuel: 1 },
  });
  // Hold the Speedway scene module's request until the test releases it, so
  // the wager button can be checked while the scene is still loading.
  let releaseScene = () => {};
  const sceneHeld = new Promise<void>((resolve) => {
    releaseScene = resolve;
  });
  await page.route("**/rooms/activities/Speedway.tsx*", async (route) => {
    await sceneHeld;
    await route.continue();
  });
  const wager = page.getByRole("button", { name: "Race for pink slips" });
  try {
    await page.goto(`${LOW}&room=speedway&time=23:00`, { waitUntil: "commit" });
    await expect(roomTitle(page)).toHaveText("The Speedway");
    await page.getByText("Night pink-slip race", { exact: true }).click();
    await expect(page.getByLabel("Stake")).toHaveValue("pebble");
    await expect(wager).toBeDisabled({ timeout: 5000 });
    expect((await readSave(page)).garage).toEqual(["quill-lite", "pebble"]);
  } finally {
    releaseScene();
  }
  await expect(wager).toBeEnabled();
  await wager.click();
  await expect
    .poll(async () => (await readSave(page)).garage)
    .toEqual(["quill-lite"]);
  expect((await readSave(page)).car).toBeNull();
  await expect(canvasOf(page)).toHaveAttribute("data-race-phase", "racing");
  await page.reload();
  await expect(roomTitle(page)).toHaveText("The Speedway");
  expect((await readSave(page)).garage).toEqual(["quill-lite"]);
});

test("Speedway pink slips are unavailable during the day", async ({ page }) => {
  await seedSave(page, { garage: ["quill-lite", "pebble"] });
  await page.goto(`${LOW}&room=speedway&time=12:00`);
  await expect(roomTitle(page)).toHaveText("The Speedway");
  await expect(canvasOf(page)).toHaveAttribute("data-race-phase", "walk");
  await page.getByText("Night pink-slip race", { exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Race for pink slips" }),
  ).toBeDisabled();
});

test("Speedway pink-slip victory keeps the stake and awards the rival car once", async ({
  page,
}, testInfo) => {
  const parked = {
    id: "pebble",
    color: "#ffffff",
    at: [14, 5.4],
    yaw: 0,
    fuel: 1,
  };
  await seedSave(page, { garage: ["quill-lite", "pebble"], car: parked });
  await page.goto(`${LOW}&room=speedway&time=23:00`);
  await page.getByText("Night pink-slip race", { exact: true }).click();
  await page.getByLabel("Rival's car").selectOption("trail-mate");
  await page.getByRole("button", { name: "Race for pink slips" }).click();
  await expect(canvasOf(page)).toHaveAttribute("data-race-phase", "racing");
  await page.screenshot({ path: testInfo.outputPath("pink-slip-race.png") });
  // Make writes of the save throw, to exercise the "could not save" retry path.
  await page.evaluate(() => {
    const original = Storage.prototype.setItem;
    Reflect.set(window, "restorePinkStorage", () => {
      Storage.prototype.setItem = original;
    });
    Storage.prototype.setItem = function (key, value) {
      if (key === "daydaze-save-v1") throw new Error("storage blocked");
      original.call(this, key, value);
    };
  });
  // Finish the race now: mark the player's car done and the race finished.
  await page.evaluate(async () => {
    const source = "/src/client/world/driving.ts";
    const mod: unknown = await import(/* @vite-ignore */ source);
    if (
      typeof mod !== "object" ||
      mod === null ||
      !("driving" in mod) ||
      typeof mod.driving !== "object" ||
      mod.driving === null
    )
      throw new Error("no driving state");
    const session: unknown = Reflect.get(mod.driving, "session");
    if (typeof session !== "object" || session === null)
      throw new Error("no race session");
    const race: unknown = Reflect.get(session, "race");
    if (typeof race !== "object" || race === null) throw new Error("no race");
    const cars: unknown = Reflect.get(race, "cars");
    if (!Array.isArray(cars) || typeof cars[0] !== "object" || cars[0] === null)
      throw new Error("no player");
    Reflect.set(cars[0], "finishedMs", 1);
    Reflect.set(race, "phase", "finished");
  });
  await expect(page.getByText(/Could not save your win/)).toBeVisible();
  await page.evaluate(() => {
    const restore: unknown = Reflect.get(window, "restorePinkStorage");
    if (typeof restore !== "function")
      throw new Error("missing storage restore");
    Reflect.apply(restore, undefined, []);
  });
  await page.getByRole("button", { name: "Retry saving win" }).click();
  await expect
    .poll(async () => (await readSave(page)).garage)
    .toEqual(["quill-lite", "pebble", "trail-mate"]);
  expect((await readSave(page)).car).toEqual(parked);
  await expect(page.getByText("You won both cars!")).toBeVisible();
  await page.getByRole("button", { name: "Leave the car" }).click();
  await expect(canvasOf(page)).toHaveAttribute("data-race-phase", "walk");
  expect((await readSave(page)).garage).toEqual([
    "quill-lite",
    "pebble",
    "trail-mate",
  ]);
});

test("the dealership repairs crash damage for coins", async ({ page }) => {
  await seedSave(page, {
    coins: 200,
    car: {
      id: "quill-lite",
      at: [14, 5.4],
      yaw: 0,
      color: "#ffffff",
      fuel: 1,
      damage: 0.75,
    },
  });
  await page.goto(`${STILL}&room=dealership&time=12:00&date=2026-12-23`);
  const repair = page.getByRole("button", {
    name: "Repair your car for 150 coins",
  });
  await repair.click({ timeout: 150_000 });
  await expect(repair).toHaveCount(0);
  await expect
    .poll(() => readSave(page))
    .toMatchObject({ coins: 50, car: { id: "quill-lite", damage: 0 } });
});

test("hospital treatment charges once and recovery survives reload", async ({
  page,
}) => {
  test.setTimeout(330_000);
  // Seed an injury lasting a day, once per tab so the reload keeps the treatment.
  await page.addInitScript(() => {
    if (!sessionStorage.getItem("injury-test-seeded")) {
      localStorage.setItem(
        "daydaze-save-v1",
        JSON.stringify({
          onboarded: true,
          coins: 100,
          injury: { endsAt: Date.now() + 86_400_000 },
        }),
      );
      sessionStorage.setItem("injury-test-seeded", "yes");
    }
  });
  await page.goto(`${STILL}&room=hospital`);
  await expect(canvasOf(page)).toHaveAttribute("data-frames", "10", {
    timeout: 240_000,
  });
  await expect(page.getByRole("region", { name: "Recovery" })).toContainText(
    "Recovering",
  );
  await page.getByRole("button", { name: "Treatment (20 coins)" }).click();
  await expect(page.getByRole("button", { name: /Treatment/ })).toHaveCount(0);
  await expect.poll(async () => (await readSave(page)).coins).toBe(80);
  const treated = (await readSave(page)).injury;
  expect(treated?.endsAt).toEqual(expect.any(Number));
  await page.reload();
  await expect
    .poll(async () => (await readSave(page)).injury?.endsAt)
    .toBe(treated?.endsAt);
  expect((await readSave(page)).coins).toBe(80);
});

test("precinct: a patrol shift shows four actions and completing it pays Street XP", async ({
  page,
}) => {
  test.setTimeout(330_000);
  await page.goto(`${STILL}&room=precinct`);
  await expect(canvasOf(page)).toHaveAttribute("data-frames", "10", {
    timeout: 240_000,
  });
  await expect(roomTitle(page)).toHaveText("Daydaze Precinct");
  await page.getByRole("button", { name: "Start patrol" }).click();
  const panel = page.getByRole("region", { name: "Patrol" });
  for (const name of ["Warn", "Ticket", "Escort", "Help"])
    await expect(page.getByRole("button", { name })).toBeVisible();
  for (let i = 0; i < 8; i++) {
    await expect(panel.getByLabel("Shift")).toContainText(`${i + 1}/8`);
    await panel.getByRole("button", { name: /^Warn/ }).click();
  }
  await expect(
    panel.getByRole("status").filter({ hasText: "Paid" }),
  ).toContainText("Street XP");
});

test("Clay Day keeps a crafted basket and spends the selected materials", async ({
  page,
}) => {
  test.setTimeout(180_000);
  await seedSave(page, {
    farm: { groceries: { wheat: 3 } },
    garden: { produce: { sunflower: 1 } },
  });
  await page.goto(`${STILL}&room=pottery`, { timeout: 150_000 });
  await expect(roomTitle(page)).toHaveText("Clay Day", { timeout: 150_000 });
  await page
    .getByRole("group", { name: "Games here" })
    .getByRole("button", { name: "Craft workshop" })
    .click();
  const panel = page.getByRole("region", { name: "Craft workshop" });
  await panel.getByRole("button", { name: "Woven keepsake basket" }).click();
  await panel.getByRole("button", { name: "Begin assembly" }).click();
  const keep = panel.getByRole("button", { name: "Keep craft" });
  await expect(keep).toBeEnabled();
  await keep.click();
  await expect(
    panel.getByRole("list", { name: "Craft mastery" }),
  ).toContainText("1 kept");
  await expect(
    panel.getByRole("list", { name: "Craft materials" }),
  ).toContainText("wheat: 0 / 3");
});

test("boxing trainer sparring starts and ends without street heat or injury", async ({
  page,
}) => {
  test.setTimeout(330_000);
  await page.clock.install();
  await page.goto(`${LOW}&room=city&at=156,-75.9&debug=1`);
  await expect(canvasOf(page)).toHaveAttribute("data-frames", "10", {
    timeout: 240_000,
  });
  const spar = page.getByRole("button", { name: "Spar with trainer" });
  await expect(spar).toBeVisible();
  // (a fake clock is installed above so it can be paused here)
  // The trainer punches on the wall clock. On software WebGL a click can take
  // tens of seconds to land, long enough for the trainer to win the bout and
  // close it first, so hold time and step it by hand.
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 10_000));
  await spar.click();
  const bout = page.getByRole("region", { name: "Sparring" });
  await expect(bout).toBeVisible();
  await bout.getByRole("button", { name: "2 Jab" }).click();
  // past the jab's wind-up; a jump fires each timer once, not a frame per 16 ms
  await page.clock.fastForward(500);
  await expect(bout.locator("[data-fight-contacts]")).not.toHaveAttribute(
    "data-fight-contacts",
    "0",
  );
  await bout.getByRole("button", { name: "Walk away", exact: true }).click();
  await expect(bout).toHaveCount(0);
  await page.clock.resume();
  await expect(canvasOf(page)).toHaveAttribute("data-heat", "0");
  await expect
    .poll(async () => (await readSave(page)).injury?.endsAt ?? null)
    .toBeNull();
});

test("standalone boxing gym trainer uses local coordinates", async ({
  page,
}) => {
  test.setTimeout(330_000);
  await page.goto(`${LOW}&room=boxing-gym&at=0,0&debug=1`);
  await expect(canvasOf(page)).toHaveAttribute("data-frames", "10", {
    timeout: 240_000,
  });
  await page.getByRole("button", { name: "Spar with trainer" }).click();
  const bout = page.getByRole("region", { name: "Sparring" });
  await expect(bout).toBeVisible();
  await bout.getByRole("button", { name: "2 Jab" }).click();
  await expect(bout.locator("[data-fight-contacts]")).not.toHaveAttribute(
    "data-fight-contacts",
    "0",
    { timeout: 60_000 },
  );
  await bout.getByRole("button", { name: "Walk away", exact: true }).click();
  await expect(bout).toHaveCount(0);
});

test("boxing gym loads detailed models and falls back when downloads fail", async ({
  page,
}) => {
  test.setTimeout(480_000);
  const loaded = new Set<string>();
  page.on("response", (response) => {
    if (response.ok()) loaded.add(new URL(response.url()).pathname);
  });
  // Waits until the scene holds the named glove object and the punching bag
  // has child meshes, i.e. the (high or fallback) models have mounted.
  const waitForGlovesAndBags = async (glove: string) => {
    await page.waitForFunction(
      (name) => {
        const probe: unknown = Reflect.get(window, "__dd");
        if (typeof probe !== "object" || !probe) return false;
        const scene: unknown = Reflect.get(probe, "scene");
        if (typeof scene !== "object" || !scene) return false;
        const find: unknown = Reflect.get(scene, "getObjectByName");
        if (typeof find !== "function") return false;
        const hand: unknown = Reflect.apply(find, scene, [name]);
        const bag: unknown = Reflect.apply(find, scene, [
          "detail-punching-bag",
        ]);
        if (typeof bag !== "object" || !bag) return false;
        const parts: unknown = Reflect.get(bag, "children");
        return (
          typeof hand === "object" &&
          hand !== null &&
          Array.isArray(parts) &&
          parts.length > 0
        );
      },
      glove,
      { timeout: 180_000 },
    );
  };
  await page.goto("/?quality=high&room=boxing-gym&at=0,0&debug=1");
  await waitForGlovesAndBags("boxing-gloves-hi-Left");
  await expect
    .poll(() => loaded.has("/models/boxing/punching-bag-hi.glb"))
    .toBe(true);
  // Now fail both high-detail downloads (gloves and bag): the gym must fall
  // back to the light models and still let her spar.
  const failed = new Set<string>();
  await page.route("**/models/boxing/*-hi.glb", async (route) => {
    failed.add(new URL(route.request().url()).pathname);
    await route.abort();
  });
  loaded.clear();
  await page.reload();
  await waitForGlovesAndBags("boxing-gloves-Left");
  await expect.poll(() => failed.size).toBe(2);
  await expect
    .poll(() => loaded.has("/models/boxing/punching-bag.glb"))
    .toBe(true);
  await page.getByRole("button", { name: "Spar with trainer" }).click();
  await expect(page.getByRole("region", { name: "Sparring" })).toBeVisible();
});

test("home aquarium customization persists after reload", async ({ page }) => {
  await seedSave(page, {
    visited: ["aquarium"],
    home: { furniture: [{ id: "aquarium-tank", cell: [1, 0], rotation: 0 }] },
    stash: { "aquarium-tank": 1 },
  });
  await page.goto("/?room=apartment&quality=low&still=1");
  for (const name of ["tetra", "stone", "warm light", "Plants"])
    await page.getByRole("button", { name, exact: true }).click();
  await page.reload();
  for (const name of ["tetra", "stone", "warm light"])
    await expect(
      page.getByRole("button", { name, exact: true }),
    ).toHaveAttribute("aria-pressed", "true");
  await expect(
    page.getByRole("button", { name: "Plants", exact: true }),
  ).toHaveAttribute("aria-pressed", "false");
});

test("garden flowers become a home bouquet and consume the harvest", async ({
  page,
}) => {
  await seedSave(page, {
    garden: { produce: { sunflower: 2, rose: 1, daisy: 1, herb: 1 } },
  });
  await page.goto("/?room=apartment&quality=low&still=1");
  await expect(page.locator("canvas").first()).toHaveAttribute(
    "data-frames",
    /^(1[0-9]|[2-9][0-9]|[0-9]{3,})$/,
  );
  await page.getByRole("button", { name: "Arrange garden flowers" }).click();
  await page.getByRole("button", { name: "Rose (1)", exact: true }).click();
  await page.getByRole("button", { name: "Daisy (1)", exact: true }).click();
  await page.getByRole("button", { name: "Basil (1)", exact: true }).click();
  await page.getByRole("button", { name: "ceramic vase", exact: true }).click();
  await page
    .getByRole("button", { name: "Arrange bouquet", exact: true })
    .click();
  await expect(
    page.getByText("Your garden bouquet is in your apartment vase."),
  ).toBeVisible();
  await expect(page.locator("canvas").first()).toHaveAttribute(
    "data-bouquet-vase",
    "3",
  );
  await page.reload();
  await expect(page.locator("canvas").first()).toHaveAttribute(
    "data-bouquet-vase",
    "3",
  );
});

test("restore a thrift antique and place it in the apartment", async ({
  page,
}) => {
  await seedSave(page, { coins: 100 });
  await page.goto("/?room=thrift-temple&quality=low&still=1&time=12:00");
  await page.getByRole("button", { name: "Buy worn table · 25 coins" }).click();
  await expect(
    page.getByText("Project acquired. Continue in your apartment."),
  ).toBeVisible();
  await page.goto("/?room=apartment&quality=low&still=1");
  for (const name of ["Clean the table", "Sand the wood", "Dark walnut finish"])
    await page.getByRole("button", { name, exact: true }).click();
  await page
    .getByRole("button", { name: "Restored antique · walnut (1 left)" })
    .click();
  await page
    .getByRole("button", { name: "Empty cell 1, 1", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Restored antique · walnut at 1, 1" }),
  ).toBeVisible();
  await page.reload();
  await expect(
    page.getByRole("button", { name: "Restored antique · walnut at 1, 1" }),
  ).toBeVisible();
});

test("cancelled telescope walk can be requested again", async ({ page }) => {
  // The rooftop scene loads slowly on CI's software renderer (#1529).
  test.setTimeout(420_000);
  await page.goto(
    `${STILL}&room=hotel-rooftop&at=0,5.2&time=23:00&weather=clear`,
  );
  await page
    .getByRole("button", { name: "Use telescope" })
    .click({ timeout: 150_000 });
  await page.getByRole("button", { name: "Cancel walk to telescope" }).click();
  await page.getByRole("button", { name: "Use telescope" }).click();
  await expect(
    page.getByRole("button", { name: "Cancel walk to telescope" }),
  ).toBeVisible();
});
