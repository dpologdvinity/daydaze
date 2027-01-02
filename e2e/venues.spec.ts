// Playwright end-to-end tests for the venues and their minigames: nightlife
// (Velvet Room, Pulse, karaoke, Trivia and Game-show nights, event looks),
// dining and shifts (barista, halo-halo, ramen, sushi, boba), shops and
// services (thrift, salon, piercing, florist, dealership, galleria), parks and
// animals (zoo, farm, community garden, aquarium, museum), rides and water
// (amusement park, water park, marina, reef dive, fishing), sports and arcades
// (bowling, mini golf, stadium, courtside, ice rink, laser tag, paintball),
// plus debug-button room travel and dance/emote pickers. Client suite spec
// (e2e/config/playwright.config.ts).
//
// Each test opens one room by URL (`?room=<id>&quality=low[&still=1]`; see
// client-helpers.ts) and drives its panel with role locators. Waits are on the
// canvas's `data-*` attributes (`data-frames` reaching 10, `data-seated`,
// `data-race-phase`, `data-ridden`, `data-buzz`, ...) and on `expect` timeouts,
// never waitForTimeout; the long timeouts are for first shader compiles on the
// CPU SwiftShader renderer. Minigames that need quick input use in-page
// loops or the dev-only modules (`import("/src/...")`, dev build only).
// 18+ rooms add `?adult=1` (the dev flag; AGENTS.md age rules). Each test
// asserts no console or page errors where it calls `collectErrors`.
import { expect, test } from "@playwright/test";
import { dayOf } from "../src/game/economy/challenges.ts";
import { itemLabel, thriftFind } from "../src/game/economy/shop.ts";
import { SONGS } from "../src/game/karaoke/karaokeSongs.ts";
import { completeBaristaShift } from "./barista.ts";
import { dockAction } from "./dock.ts";
import { castOnce } from "./fishing.ts";
import {
  LOW,
  STILL,
  VELVET,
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

test("Photon Zone: a laser tag round tags a rival for points", async ({
  page,
}) => {
  test.setTimeout(600_000);
  const errors = collectErrors(page);
  await page.goto(`${LOW}&room=laser-tag`);
  await page
    .getByRole("button", { name: "Suit up" })
    .click({ timeout: 300_000 });
  const score = page.getByLabel("Score");
  // rivals pop out every few seconds, and a click from here takes whole
  // frames on a slow runner: fire at all four from inside the page every
  // 50 ms until a tag lands
  // (resolves once the score no longer starts with "0 points")
  await page.evaluate(
    () =>
      new Promise<void>((done) => {
        const id = window.setInterval(() => {
          for (const b of document.querySelectorAll<HTMLButtonElement>(
            '[aria-label="Fire at"] button',
          ))
            b.click();
          const text =
            document.querySelector('[aria-label="Score"]')?.textContent ?? "";
          if (!/^0 points/.test(text)) {
            window.clearInterval(id);
            done();
          }
        }, 50);
      }),
  );
  await expect(score).not.toContainText(/^0 points/);
  expect(errors).toEqual([]);
});

test("Skyline Supply sells a snack and a water for coins", async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto(`${STILL}&room=market&time=12:00&date=2026-12-23`);
  await expect(roomTitle(page)).toHaveText("Skyline Supply", {
    timeout: 150_000,
  });
  await page.getByRole("button", { name: "Buy a snack (3 coins)" }).click();
  await page.getByRole("button", { name: "Buy a water (2 coins)" }).click();
  await expect(page.getByText("95 coins")).toBeVisible();
  expect(errors).toEqual([]);
});

test("a vending machine in Skyline Supply sells a soda for coins", async ({
  page,
}) => {
  const errors = collectErrors(page);
  // standing in front of the machine on the east wall
  await page.goto(`${STILL}&room=market&time=12:00&date=2026-12-23&at=7,-2.8`);
  await expect(roomTitle(page)).toHaveText("Skyline Supply", {
    timeout: 150_000,
  });
  const panel = page.getByRole("region", { name: "Vending machine" });
  await expect(panel).toBeVisible({ timeout: 60_000 });
  await expect(panel).toHaveCSS("position", "fixed");
  await expect(
    panel.getByRole("heading", { name: "Vending machine", exact: true }),
  ).toBeVisible();
  await panel.getByRole("button", { name: /Mango Moon Soda/ }).click();
  await expect(panel.getByRole("status")).toHaveText("Mango Moon Soda dropped");
  // the room header and the panel both show the wallet
  await expect(page.getByText("97 coins").first()).toBeVisible();
  expect(errors).toEqual([]);
});

test("Splat City: a paintball round marks a rival for points", async ({
  page,
}) => {
  test.setTimeout(330_000);
  const errors = collectErrors(page);
  await page.goto(`${LOW}&room=paintball`);
  await page
    .getByRole("button", { name: "Gear up" })
    .click({ timeout: 150_000 });
  // a click from here takes whole frames on a slow runner: fire from inside
  // the page, one rival per tick so each shot's result shows before the next
  // overwrites it, until the status says "Tagged!"
  await page.evaluate(
    () =>
      new Promise<void>((done) => {
        const status = document.querySelector(
          '[aria-label="Paintball"] [role="status"]',
        );
        if (!status) throw new Error("no paintball status");
        let n = 0;
        const id = window.setInterval(() => {
          const buttons = document.querySelectorAll<HTMLButtonElement>(
            '[aria-label="Fire at"] button',
          );
          buttons[n++ % buttons.length]?.click();
        }, 50);
        new MutationObserver((_, watch) => {
          if (/Tagged!/.test(status.textContent ?? "")) {
            window.clearInterval(id);
            watch.disconnect();
            done();
          }
        }).observe(status, {
          childList: true,
          subtree: true,
          characterData: true,
        });
      }),
  );
  expect(errors).toEqual([]);
});

test("Loft Studios: pick an instrument and play notes from the panel and keys", async ({
  page,
}) => {
  const errors = collectErrors(page);
  await page.goto(`${STILL}&room=music-studio`);
  const panel = page.getByRole("region", { name: "Instruments" });
  await panel
    .getByRole("button", { name: "Drums" })
    .click({ timeout: 150_000 });
  await expect(panel.getByRole("button", { name: "Drums" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await panel.getByRole("button", { name: "Snare" }).click();
  await expect(panel).toHaveAttribute("data-last-note", "drums:1");
  const marimba = panel.getByRole("button", { name: "Marimba" });
  await marimba.click();
  await expect(marimba).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.press("3");
  await expect(panel).toHaveAttribute("data-last-note", "marimba:2");
  expect(errors).toEqual([]);
});

test("Daydaze Zoo loads and renders", async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto(`${LOW}&room=zoo`);
  await expect(roomTitle(page)).toHaveText("Daydaze Zoo", { timeout: 150_000 });
  await expect(page.locator("canvas")).toHaveAttribute("data-frames", "10", {
    timeout: 150_000,
  });
  expect(errors).toEqual([]);
});

test("adopt a pet at the zoo: it comes along to the next room", async ({
  page,
}) => {
  test.setTimeout(330_000);
  const errors = collectErrors(page);
  await page.goto(`${LOW}&room=zoo&debug=1`);
  await page
    .getByRole("group", { name: "Games here" })
    .getByRole("button", { name: "Adopt a pet" })
    .click({ timeout: 150_000 });
  const panel = page.getByRole("region", { name: "Pet adoption" });
  await panel.getByRole("button", { name: "Cat" }).click();
  await panel.getByLabel("Pet's name").fill("Mochi");
  await panel.getByRole("button", { name: "Adopt Cat" }).click();
  await expect(page.getByRole("region", { name: "Your pet" })).toContainText(
    "Mochi the Cat",
  );
  // it stands beside you
  await expect
    .poll(async () =>
      Number(await canvasOf(page).getAttribute("data-pet-dist")),
    )
    .toBeLessThan(3);
  // and arrives with you in the next room
  await page.getByRole("button", { name: "Go to Plaza" }).click();
  await expect(roomTitle(page)).toHaveText("Daydaze Plaza");
  await expect
    .poll(async () =>
      Number(await canvasOf(page).getAttribute("data-pet-dist")),
    )
    .toBeLessThan(3);
  expect(errors).toEqual([]);
});

test("zoo pet show: practice a trick, perform five cues and earn a ribbon", async ({
  page,
}) => {
  const errors = collectErrors(page);
  await seedSave(page, {
    pet: { kind: "cat", name: "Mochi", adoptedAt: 1, fedAt: 1 },
  });
  await page.goto(`${STILL}&room=zoo&debug=1`);
  const games = page.getByRole("group", { name: "Games here" });
  await games
    .getByRole("button", { name: "Adopt a pet" })
    .click({ timeout: 150_000 });
  const pet = page.getByRole("region", { name: "Your pet" });
  await pet.getByRole("button", { name: "Practice Sit" }).click();
  await expect(pet.getByRole("list", { name: "Trick mastery" })).toContainText(
    "Sit 1 / 10",
  );
  await games.getByRole("button", { name: "Pet show" }).click();
  const show = page.getByRole("region", { name: "Pet show" });
  await show.getByRole("button", { name: "Enter free show" }).click();
  for (let i = 0; i < 5; i++) {
    const cue = await show.getByText(/Judge's cue:/).textContent();
    const trick = cue?.split(": ")[1];
    expect(trick).toMatch(/^(Sit|Stay|Come)$/);
    if (!trick) throw new Error("Missing pet show cue");
    await show.getByRole("button", { name: trick, exact: true }).click();
  }
  await expect(show.getByRole("status")).toContainText("Bronze ribbon");
  await expect(page.getByRole("status", { name: "Prize" })).toContainText(
    "Pet show",
  );
  await expect(show).toContainText("Shows completed: 1");
  expect(errors).toEqual([]);
});

test("zoo garden agility: steer a course, earn a portrait and display it at home", async ({
  page,
}) => {
  test.setTimeout(330_000);
  const errors = collectErrors(page);
  await seedSave(page, {
    pet: { kind: "cat", name: "Mochi", adoptedAt: 1, fedAt: 1 },
  });
  await page.goto(`${STILL}&room=zoo`);
  const games = page.getByRole("group", { name: "Games here" });
  await games
    .getByRole("button", { name: "Adopt a pet" })
    .click({ timeout: 150_000 });
  const pet = page.getByRole("region", { name: "Your pet" });
  await pet.getByRole("button", { name: "Practice Sit" }).click();
  await expect(pet.getByRole("list", { name: "Trick mastery" })).toContainText(
    "Sit 1 / 10",
  );
  await games.getByRole("button", { name: "Pet show" }).click();
  const show = page.getByRole("region", { name: "Pet show" });
  await show.getByRole("button", { name: "Garden agility" }).click();
  await show.getByRole("button", { name: "Practice course" }).click();
  await expect(
    show.getByRole("group", { name: "Agility lanes" }),
  ).toBeVisible();
  await show.getByRole("button", { name: "Leave show" }).click();
  await expect(show).toContainText("Shows completed: 0");
  await show.getByRole("button", { name: "Enter free show" }).click();
  let lane = 1;
  for (let step = 0; step < 5; step++) {
    const gate = await show
      .getByText(/ · (Left|Center|Right) lane$/)
      .textContent();
    const target = gate?.endsWith("Left lane")
      ? 0
      : gate?.endsWith("Right lane")
        ? 2
        : 1;
    while (lane !== target) {
      const right = lane < target;
      await show
        .getByRole("button", { name: right ? "Move right" : "Move left" })
        .click();
      lane += right ? 1 : -1;
    }
    const cue = await show.getByText(/Judge's cue:/).textContent();
    const trick = cue?.split(": ")[1];
    if (!trick) throw new Error("Missing agility gate cue");
    await show.getByRole("button", { name: trick, exact: true }).click();
  }
  await expect(show.getByRole("status")).toContainText("Bronze ribbon");
  await expect(show.getByRole("img", { name: "Mochi portrait" })).toBeVisible();
  await show.getByRole("button", { name: "Rose bow" }).click();
  await expect(show.getByRole("button", { name: "Rose bow" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          localStorage
            .getItem("daydaze-save-v1")
            ?.includes('"accessory":"rose-bow"') ?? false,
      ),
    )
    .toBe(true);
  await page.goto(`${STILL}&room=apartment`);
  await page
    .getByRole("button", { name: "Pet portrait album" })
    .click({ timeout: 150_000 });
  const album = page.getByRole("dialog", { name: "Collections" });
  await expect(
    album.getByRole("img", { name: "Mochi portrait" }),
  ).toBeVisible();
  await expect(album.getByText("Cat · Rose bow")).toBeVisible();
  await expect(album).toContainText("Shows completed: 1");
  expect(errors).toEqual([]);
});

test("Sunny Acres Farm: plant, water, grow, harvest and sell a crop", async ({
  page,
}) => {
  const errors = collectErrors(page);
  await page.goto(`${LOW}&room=city&debug=1`);
  await expect(canvasOf(page)).toHaveAttribute("data-frames", "10", {
    timeout: 150_000,
  });

  // Enter Sunny Acres Farm via debug button
  await page.getByRole("button", { name: "Go to Sunny Acres Farm" }).click();
  await expect(roomTitle(page)).toHaveText("Sunny Acres Farm", {
    timeout: 150_000,
  });
  await expect(canvasOf(page)).toHaveAttribute("data-frames", "10", {
    timeout: 150_000,
  });

  // Plant carrot on plot 1 (Farm + FarmPanel lazy-load after city, and
  // canvas[data-frames] stays 10 across room switches)
  const plantBtn = page.getByRole("button", {
    name: "Plant Carrot on plot 1",
  });
  await expect(plantBtn).toBeVisible({ timeout: 150_000 });
  await plantBtn.click();

  // Water plot 1
  const waterBtn = page.getByRole("button", { name: "Water plot 1" });
  await expect(waterBtn).toBeVisible({ timeout: 20_000 });
  await waterBtn.click();

  // Fast forward growth past the cozy crop timer using the debug ripen button
  const ripenBtn = page.getByRole("button", { name: "Debug: Ripen crops" });
  await expect(ripenBtn).toBeVisible({ timeout: 20_000 });
  await ripenBtn.click();

  // Harvest plot 1
  const harvestBtn = page.getByRole("button", { name: "Harvest plot 1" });
  await expect(harvestBtn).toBeVisible({ timeout: 20_000 });
  await harvestBtn.click();

  await page.getByRole("button", { name: "Mastery", exact: true }).click();
  await expect(
    page.getByRole("listitem").filter({ hasText: "Carrot" }),
  ).toContainText("1 harvest");
  await expect
    .poll(async () => (await readSave(page)).progression?.hobbies)
    .toContain("farm:carrot:1");

  // Sell at farm stand
  await page.getByRole("button", { name: "Farm Stand" }).click();
  const sellBtn = page.getByRole("button", { name: "Sell all Carrot" });
  await expect(sellBtn).toBeVisible({ timeout: 20_000 });
  await sellBtn.click();

  // Animals pasture feed
  await page.getByRole("button", { name: "Pastures" }).click();
  const feedBtn = page.getByRole("button", { name: "Feed cow" });
  await expect(feedBtn).toBeVisible({ timeout: 20_000 });
  await feedBtn.click();
  await expect(page.getByText("You fed the cow! ❤️")).toBeVisible();

  expect(errors).toEqual([]);
});

test("community garden: plant, water and harvest", async ({ page }) => {
  test.setTimeout(300_000);
  const errors = collectErrors(page);
  await page.goto(`${LOW}&room=garden&debug=1`);
  await expect(roomTitle(page)).toHaveText("Community Garden", {
    timeout: 150_000,
  });
  await expect(canvasOf(page)).toHaveAttribute("data-frames", "10", {
    timeout: 150_000,
  });

  // Bed 1 is claimed by default on a fresh save. Plant Heirloom Tomato on Bed 1
  const plantBtn = page.getByRole("button", {
    name: "Plant Heirloom Tomato on bed 1",
  });
  await expect(plantBtn).toBeVisible({ timeout: 20_000 });
  await plantBtn.click();

  // Water Bed 1
  const waterBtn = page.getByRole("button", { name: "Water bed 1" });
  await expect(waterBtn).toBeVisible({ timeout: 20_000 });
  await waterBtn.click();

  // Claim Bed 2
  const claimBtn = page.getByRole("button", { name: "Claim bed 2" });
  await expect(claimBtn).toBeVisible({ timeout: 20_000 });
  await claimBtn.click();

  // Fast forward growth using +1 hour button
  const fastForwardBtn = page.getByRole("button", {
    name: "Fast-forward garden 1 hour",
  });
  await expect(fastForwardBtn).toBeVisible({ timeout: 20_000 });
  await fastForwardBtn.click();

  // Harvest Bed 1
  const harvestBtn = page.getByRole("button", { name: "Harvest bed 1" });
  await expect(harvestBtn).toBeVisible({ timeout: 20_000 });
  await harvestBtn.click();

  await page.getByRole("button", { name: "Mastery", exact: true }).click();
  await expect(
    page.getByRole("listitem").filter({ hasText: "Heirloom Tomato" }),
  ).toContainText("1 harvest");
  await expect
    .poll(async () => (await readSave(page)).progression?.hobbies)
    .toContain("garden:tomato:1");

  // Verify produce stored in shed
  await page.getByRole("button", { name: "Produce Shed" }).click();
  const tomatoCount = page.locator('[data-produce-count="tomato"]');
  await expect(tomatoCount).toBeVisible({ timeout: 20_000 });
  const countText = await tomatoCount.textContent();
  expect(Number(countText)).toBeGreaterThan(0);

  expect(errors).toEqual([]);
});

test("the Scrambler, the Starship and the Super Slide take riders", async ({
  page,
}) => {
  test.setTimeout(700_000);
  const errors = collectErrors(page);
  for (const ride of ["scrambler", "starship", "super-slide"]) {
    await page.goto(`${LOW}&room=amusement-park&ride=${ride}`);
    // a slow frame can skip past "riding": wait on the rides finished
    await expect(canvasOf(page)).toHaveAttribute("data-ridden", "1", {
      timeout: 200_000,
    });
  }
  expect(errors).toEqual([]);
});

test("Kiddie Land: the toy train takes a rider once round its oval", async ({
  page,
}) => {
  test.setTimeout(330_000);
  const errors = collectErrors(page);
  await page.goto(`${LOW}&room=amusement-park&ride=kiddie-train`);
  // a lap is 28 s of scene time: wait on the rides finished, then on the step-off
  await expect(canvasOf(page)).toHaveAttribute("data-ridden", "1", {
    timeout: 240_000,
  });
  await expect(canvasOf(page)).toHaveAttribute("data-ride-state", "idle", {
    timeout: 60_000,
  });
  expect(errors).toEqual([]);
});

test("Daydaze Motors sells a car into your garage", async ({ page }) => {
  const errors = collectErrors(page);
  await seedSave(page, { coins: 500 });
  await page.goto(`${STILL}&room=dealership&time=12:00&date=2026-12-23`);
  const list = page.getByRole("region", { name: "Cars for sale" });
  await list
    .getByRole("button", { name: "Buy the Pebble for 140 coins" })
    .click({ timeout: 150_000 });
  await expect(
    list.getByRole("button", { name: "Pebble: owned" }),
  ).toBeDisabled();
  const saved = await readSave(page);
  expect(saved.coins).toBe(360);
  expect(saved.garage).toContain("pebble");
  expect(saved.car?.id).toBe("pebble");
  expect(errors).toEqual([]);
});

test("the Midnight Horn seats the player at a candlelit table", async ({
  page,
}) => {
  test.setTimeout(330_000);
  const errors = collectErrors(page);
  await page.goto(`${LOW}&room=jazz-club`);
  await page
    .getByRole("button", { name: "Take a seat" })
    .click({ timeout: 150_000 });
  await expect(canvasOf(page)).toHaveAttribute("data-seated", /jazz-/, {
    timeout: 120_000,
  });
  expect(errors).toEqual([]);
});

test("Vinyl Vault sells a record that plays at home", async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto(
    `${STILL}&room=vinyl-vault&time=12:00&date=2026-12-23&debug=1`,
  );
  const racks = page.getByRole("region", { name: "Records" });
  await racks
    .getByRole("button", { name: "Buy Roller Disco" })
    .click({ timeout: 150_000 });
  await expect(
    racks.getByRole("button", { name: "Roller Disco: owned" }),
  ).toBeDisabled();
  await page.getByRole("button", { name: "Go to Apartment" }).click();
  await page
    .getByRole("combobox", { name: "Record" })
    .selectOption({ label: "Roller Disco" }, { timeout: 150_000 });
  const saved = await readSave(page);
  expect(saved.records).toEqual(["roller-disco"]);
  expect(saved.coins).toBe(70);
  expect(errors).toEqual([]);
});

test("the halo-halo counter: a shift takes a ticket and scores a glass", async ({
  page,
}) => {
  test.setTimeout(330_000);
  const errors = collectErrors(page);
  await page.goto(`${LOW}&room=halo-halo-cafe&time=12:00&date=2026-12-23`);
  const panel = page.getByRole("region", { name: "Halo-halo counter" });
  await panel
    .getByRole("button", { name: "Build some halo-halo" })
    .click({ timeout: 150_000 });
  await panel.getByRole("button", { name: "Shaved ice" }).click();
  await expect(panel).toContainText("In the cup: Shaved ice");
  await panel.getByRole("button", { name: "Hand it over" }).click();
  await expect(panel.getByLabel("Shift")).toContainText("2/8");
  expect(errors).toEqual([]);
});

test("Ramen Rush: a shift takes a ticket and scores a bowl", async ({
  page,
}) => {
  test.setTimeout(330_000);
  const errors = collectErrors(page);
  await page.goto(`${LOW}&room=ramen-shop&time=12:00&date=2026-12-23`);
  const panel = page.getByRole("region", { name: "Ramen Rush" });
  await panel
    .getByRole("button", { name: "Work the counter" })
    .click({ timeout: 150_000 });
  await panel.getByRole("button", { name: "Miso broth" }).click();
  await expect(panel).toContainText("In the bowl: Miso broth");
  await panel.getByRole("button", { name: "Hand it over" }).click();
  await expect(panel.getByLabel("Shift")).toContainText("2/8");
  expect(errors).toEqual([]);
});

test("Sushi Catch: a round starts and the belt brings plates", async ({
  page,
}) => {
  test.setTimeout(330_000);
  const errors = collectErrors(page);
  await page.goto(`${LOW}&room=sushi-bar`);
  const panel = page.getByRole("region", { name: "Sushi Catch" });
  await panel
    .getByRole("button", { name: "Catch some sushi" })
    .click({ timeout: 150_000 });
  await expect(panel.getByLabel("Ticket")).toContainText("Ticket 1:");
  // the first plate reaches you a few seconds in
  await expect(panel.getByLabel("In front of you")).not.toContainText(
    "nothing yet",
    { timeout: 60_000 },
  );
  await panel.getByRole("button", { name: "Stop" }).click();
  await expect(
    panel.getByRole("button", { name: "Catch some sushi" }),
  ).toBeVisible();
  expect(errors).toEqual([]);
});

test("the zoo's photo hunt: a list, and a snap", async ({ page }) => {
  test.setTimeout(330_000);
  const errors = collectErrors(page);
  await page.goto(`${LOW}&room=zoo`);
  const panel = page.getByRole("region", { name: "Safari photo hunt" });
  await panel
    .getByRole("button", { name: "Start a photo hunt" })
    .click({ timeout: 150_000 });
  await expect(panel.getByRole("list", { name: "Your list" })).toBeVisible();
  await expect(
    panel.getByRole("list", { name: "Your list" }).getByRole("listitem"),
  ).toHaveCount(4);
  await panel.getByRole("button", { name: "Snap" }).click();
  // from the gate something or nothing is in frame; either way it answers
  await expect(panel.getByRole("status")).toContainText(/Got it|Nothing/);
  expect(errors).toEqual([]);
});

test("curling at the ice rink: aim, weight, and the stone slides", async ({
  page,
}) => {
  test.setTimeout(330_000);
  const errors = collectErrors(page);
  await page.goto(`${LOW}&room=ice-rink`);
  // CurlingSheet resets the end on unmount, so wait for settled frames first
  await expect(canvasOf(page)).toHaveAttribute("data-frames", "10", {
    timeout: 150_000,
  });
  await page
    .getByRole("group", { name: "Games here" })
    .getByRole("button", { name: "Curling" })
    .click({ timeout: 150_000 });
  const panel = page.getByRole("region", { name: "Curling" });
  await panel.getByRole("button", { name: "Throw some stones" }).click();
  await panel.getByRole("button", { name: "Set aim" }).click();
  await panel.getByRole("button", { name: "Throw!" }).click();
  await expect(panel.getByRole("button", { name: "Sweep!" })).toBeVisible();
  // it comes to rest, and the next stone is up
  await expect(panel.getByLabel("Score")).toContainText("Stone 2/6", {
    timeout: 120_000,
  });
  expect(errors).toEqual([]);
});

test("feeding time at the zoo: fill a bucket and feed an enclosure", async ({
  page,
}) => {
  test.setTimeout(330_000);
  const errors = collectErrors(page);
  await page.goto(`${LOW}&room=zoo`);
  await page
    .getByRole("group", { name: "Games here" })
    .getByRole("button", { name: "Feeding time" })
    .click({ timeout: 150_000 });
  const panel = page.getByRole("region", { name: "Feeding time" });
  await panel.getByRole("button", { name: "Start feeding time" }).click();
  await panel.getByRole("button", { name: "Hay" }).click();
  await expect(panel).toContainText("In the bucket: Hay");
  await panel.getByRole("button", { name: "Feed them" }).click();
  await expect(panel.getByLabel("Shift")).toContainText("2/8");
  expect(errors).toEqual([]);
});

test("Lune: take a chair at a table for two", async ({ page }) => {
  test.setTimeout(330_000);
  const errors = collectErrors(page);
  await page.goto(`${LOW}&room=lune`);
  const canvas = canvasOf(page);
  await page
    .getByRole("button", { name: "Take a seat" })
    .click({ timeout: 150_000 });
  await expect(canvas).toHaveAttribute("data-seated", /lune-chair/, {
    timeout: 150_000,
  });
  expect(errors).toEqual([]);
});

test("Reef Spotter: watch the parade, then count", async ({ page }) => {
  test.setTimeout(330_000);
  const errors = collectErrors(page);
  await page.goto(`${LOW}&room=aquarium`);
  await page
    .getByRole("group", { name: "Games here" })
    .getByRole("button", { name: "Reef Spotter" })
    .click({ timeout: 150_000 });
  const panel = page.getByRole("region", { name: "Reef Spotter" });
  await panel.getByRole("button", { name: "Watch the reef" }).click();
  const count = panel.getByRole("spinbutton");
  // the window shows only during the parade; a slow runner may be past it
  await expect(panel.getByLabel("Reef window").or(count)).toBeVisible();
  await expect(count).toBeVisible({ timeout: 60_000 });
  await count.fill("2");
  await panel.getByRole("button", { name: "Answer" }).click();
  await expect(panel.getByLabel("Score")).toContainText("Round 2/5");
  expect(errors).toEqual([]);
});

test("the Marina's jet-ski race starts round the buoys", async ({ page }) => {
  test.setTimeout(330_000);
  const errors = collectErrors(page);
  await page.goto(`${LOW}&room=marina`);
  await page
    .getByRole("group", { name: "Games here" })
    .getByRole("button", { name: "Jet-ski race" })
    .click({ timeout: 150_000 });
  await page.getByRole("button", { name: "Race the Harbor Run" }).click();
  const canvas = canvasOf(page);
  await expect(canvas).toHaveAttribute("data-race-phase", "racing", {
    timeout: 120_000,
  });
  await expect(page.getByText("Lap 1 of 3")).toBeVisible();
  await page.getByRole("button", { name: "Leave the car" }).click();
  await expect(canvas).toHaveAttribute("data-race-phase", "walk");
  expect(errors).toEqual([]);
});

test("the boba bar: a shift takes a ticket and scores a cup", async ({
  page,
}) => {
  test.setTimeout(330_000);
  const errors = collectErrors(page);
  await page.goto(`${LOW}&room=boba-matcha&time=12:00&date=2026-12-23`);
  const panel = page.getByRole("region", { name: "Boba bar" });
  await panel
    .getByRole("button", { name: "Shake some boba" })
    .click({ timeout: 150_000 });
  await expect(panel.getByRole("status")).toContainText("Ticket:");
  await panel.getByRole("button", { name: "Tapioca pearls" }).click();
  await expect(panel).toContainText("In the cup: Tapioca pearls");
  await panel.getByRole("button", { name: "Hand it over" }).click();
  await expect(panel.getByLabel("Shift")).toContainText("2/8");
  expect(errors).toEqual([]);
});

test("the Blowout Bar's nail station: paint a nail, hand over the set", async ({
  page,
}) => {
  test.setTimeout(330_000);
  const errors = collectErrors(page);
  await page.goto(`${LOW}&room=salon&time=12:00&date=2026-12-23`);
  const panel = page.getByRole("region", { name: "Nail station" });
  await panel
    .getByRole("button", { name: "Do some nails" })
    .click({ timeout: 150_000 });
  await panel.getByRole("button", { name: "Cherry" }).click();
  await panel.getByRole("button", { name: "glitter" }).click();
  await panel.getByRole("button", { name: "Paint nail 1" }).click();
  await panel.getByRole("button", { name: "All done" }).click();
  await expect(panel.getByLabel("Nails", { exact: true })).toContainText(
    "Client 2/5",
  );
  await expect(panel.getByRole("status")).toContainText("/5 right");
  expect(errors).toEqual([]);
});

test("Cellar 214: pour a glass and it scores", async ({ page }) => {
  test.setTimeout(330_000);
  const errors = collectErrors(page);
  await page.goto(`${LOW}&room=wine-bar&adult=1`);
  const panel = page.getByRole("region", { name: "Wine flight" });
  await panel
    .getByRole("button", { name: "Pour a flight" })
    .click({ timeout: 150_000 });
  const pourButton = panel.getByRole("button", { name: "Hold to pour" });
  const box = await pourButton.boundingBox();
  if (!box) throw new Error("no pour button");
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await expect(panel.getByRole("status")).toContainText("Pouring");
  await page.mouse.up();
  await expect(panel.getByLabel("Flight")).toContainText("Glass 2/5");
  expect(errors).toEqual([]);
});

test("the Starlite Drive-In: a milkshake and a bench for the movie", async ({
  page,
}) => {
  test.setTimeout(330_000);
  const errors = collectErrors(page);
  await page.goto(`${LOW}&room=drive-in`);
  await page
    .getByRole("button", { name: "Take a seat" })
    .click({ timeout: 150_000 });
  await expect(canvasOf(page)).toHaveAttribute("data-seated", /drive-in-/, {
    timeout: 120_000,
  });
  expect(errors).toEqual([]);
});

test("the Boardwalk Arcade: a Skee-Ball roll scores and the next ball comes", async ({
  page,
}) => {
  test.setTimeout(330_000);
  const errors = collectErrors(page);
  await page.goto(`${LOW}&room=boardwalk-arcade`);
  const panel = page.getByRole("region", { name: "Skee-Ball" });
  await panel
    .getByRole("button", { name: "Play Skee-Ball" })
    .click({ timeout: 150_000 });
  await panel.getByRole("button", { name: "Set aim" }).click();
  await panel.getByRole("button", { name: "Roll!" }).click();
  await expect(panel.getByLabel("Score")).toContainText("Ball 2/9", {
    timeout: 60_000,
  });
  expect(errors).toEqual([]);
});

test("Swell Surf Co.: paddle out and the ride clock runs", async ({ page }) => {
  test.setTimeout(330_000);
  const errors = collectErrors(page);
  await page.goto(`${LOW}&room=surf-shack`);
  const panel = page.getByRole("region", { name: "Surfing" });
  await panel
    .getByRole("button", { name: "Paddle out" })
    .click({ timeout: 150_000 });
  await expect(panel.getByLabel("Ride")).toContainText(/2\d s|1\d s|\d s/);
  await expect
    .poll(async () => (await panel.getByLabel("Ride").textContent()) ?? "", {
      timeout: 60_000,
    })
    .not.toContain("30 s");
  expect(errors).toEqual([]);
});

test("Gallery 44: paint at the easel and hang it on the open wall", async ({
  page,
}) => {
  test.setTimeout(330_000);
  const errors = collectErrors(page);
  await page.goto(`${LOW}&room=gallery`);
  const panel = page.getByRole("region", { name: "Easel" });
  await panel
    .getByRole("button", { name: "Paint at the easel" })
    .click({ timeout: 150_000 });
  const canvas = panel.getByLabel("Your canvas");
  const box = await canvas.boundingBox();
  if (!box) throw new Error("no canvas");
  await page.mouse.move(box.x + 30, box.y + 30);
  await page.mouse.down();
  await page.mouse.move(box.x + 200, box.y + 180, { steps: 8 });
  await page.mouse.up();
  await panel.getByRole("button", { name: "Hang it" }).click();
  await expect(panel.getByRole("status")).toHaveText("Hung on the open wall.");
  expect(
    await page.evaluate(() => localStorage.getItem("daydaze-painting-v1")),
  ).toMatch(/^data:image\/png;base64,/);
  expect(errors).toEqual([]);
});

test("Sucre: a macaron tower goes up a layer or topples", async ({ page }) => {
  test.setTimeout(330_000);
  const errors = collectErrors(page);
  await page.goto(`${LOW}&room=patisserie&time=12:00&date=2026-12-23`);
  const panel = page.getByRole("region", { name: "Macaron tower" });
  await panel
    .getByRole("button", { name: "Build a tower" })
    .click({ timeout: 150_000 });
  await panel.getByRole("button", { name: "Drop" }).click();
  // wherever it landed: one high, or toppled off the stand
  await expect(panel.getByLabel("Tower")).toContainText(/1 high|0 high/);
  expect(errors).toEqual([]);
});

test("Petal & Stem: build and buy a bouquet", async ({ page }) => {
  test.setTimeout(360_000);
  const errors = collectErrors(page);
  await page.goto(`${STILL}&room=florist&time=12:00&date=2026-12-23`, {
    timeout: 150_000,
  });
  await expect(roomTitle(page)).toHaveText("Petal & Stem", {
    timeout: 150_000,
  });
  const panel = page.getByRole("region", { name: "Bouquet builder" });
  const buy = panel.getByRole("button", { name: /^(Buy bouquet|Add \d more)/ });
  await expect(buy).toBeDisabled();
  await panel
    .getByRole("button", { name: "Rose · 7 coins" })
    .click({ timeout: 150_000 });
  await expect(canvasOf(page)).toHaveAttribute("data-bouquet-stems", "1");
  await panel.getByRole("button", { name: "Tulip · 6 coins" }).click();
  await expect(buy).toBeDisabled();
  await panel.getByRole("button", { name: "Daisy · 5 coins" }).click();
  await panel.getByRole("button", { name: "cream wrap" }).click();
  await panel.getByRole("button", { name: "white ribbon" }).click();
  await expect(panel.getByRole("status")).toContainText("3 stems · 18 coins");
  await buy.click();
  await expect(panel.getByRole("status")).toContainText(
    "vase at your apartment",
  );
  await expect(page.getByText("82 coins", { exact: true })).toBeVisible();
  await expect
    .poll(() => readSave(page).then((save) => save.bouquet))
    .toEqual({
      stems: ["rose", "tulip", "daisy"],
      wrap: "cream",
      ribbon: "white",
    });
  // the bouquet stands in a vase at home, and a reload never charges again
  await page.goto(`${STILL}&room=apartment`, { timeout: 150_000 });
  await expect(canvasOf(page)).toHaveAttribute("data-bouquet-vase", "3", {
    timeout: 150_000,
  });
  const coins = await readSave(page).then((save) => save.coins);
  expect(coins).toBe(82);
  expect(errors).toEqual([]);
});

test("Dog-Ear Books: a seat by the fire", async ({ page }) => {
  test.setTimeout(330_000);
  const errors = collectErrors(page);
  await page.goto(`${LOW}&room=bookshop`);
  await page
    .getByRole("button", { name: "Take a seat" })
    .click({ timeout: 150_000 });
  await expect(canvasOf(page)).toHaveAttribute("data-seated", /books-/, {
    timeout: 120_000,
  });
  expect(errors).toEqual([]);
});

test("the Marquise Rooftop: swimsuit on, a drink, then a lounger", async ({
  page,
}) => {
  test.setTimeout(330_000);
  const errors = collectErrors(page);
  await page.goto(`${LOW}&room=hotel-rooftop&adult=1`);
  await page
    .getByRole("button", { name: "Have a drink" })
    .click({ timeout: 150_000 });
  await expect(canvasOf(page)).toHaveAttribute(
    "data-wearing",
    /bikini|one-piece/,
  );
  await page.getByRole("button", { name: "Take a seat" }).click();
  await expect(canvasOf(page)).toHaveAttribute("data-seated", /roof-/, {
    timeout: 120_000,
  });
  expect(errors).toEqual([]);
});

test("Espresso Lab: a barista shift takes a ticket and scores a drink", async ({
  page,
}) => {
  test.setTimeout(330_000);
  const errors = collectErrors(page);
  await page.goto(`${LOW}&room=espresso-lab&time=12:00&date=2026-12-23`);
  const panel = page.getByRole("region", { name: "Barista station" });
  await panel
    .getByRole("button", { name: "Start a shift" })
    .click({ timeout: 150_000 });
  await expect(panel.getByRole("status")).toContainText("Ticket:");
  await panel.getByRole("button", { name: "Espresso shot" }).click();
  await expect(panel).toContainText("In the cup: Espresso shot");
  await panel.getByRole("button", { name: "Hand it over" }).click();
  await expect(panel.getByRole("status")).toContainText(/perfect|wasn't/);
  await expect(panel.getByLabel("Shift")).toContainText("2/8");
  expect(errors).toEqual([]);
});

test("Espresso Lab: a shift below the passing threshold does not count in worked", async ({
  page,
}) => {
  test.setTimeout(330_000);
  const errors = collectErrors(page);
  await page.goto(`${LOW}&room=espresso-lab&time=12:00&date=2026-12-23`);
  const panel = page.getByRole("region", { name: "Barista station" });
  await panel
    .getByRole("button", { name: "Start a shift" })
    .click({ timeout: 150_000 });
  // empty cups are wrong orders: 0 of 8 right is below PASSING_ORDERS
  for (let i = 0; i < 8; i++)
    await panel.getByRole("button", { name: "Hand it over" }).click();
  await expect(panel).toContainText(/Paid \d+ coins and \d+ Hustle XP/);
  await expect
    .poll(() =>
      page.evaluate(() => localStorage.getItem("daydaze-save-v1") ?? ""),
    )
    .toContain('"today":1');
  const saved: unknown = await page.evaluate((): unknown =>
    JSON.parse(localStorage.getItem("daydaze-save-v1") ?? "{}"),
  );
  expect(saved).toMatchObject({ shifts: { today: 1, worked: {} } });
  expect(errors).toEqual([]);
});

test("Espresso Lab: a finished shift posts a pay slip and counts in the save", async ({
  page,
}) => {
  test.setTimeout(330_000);
  const errors = collectErrors(page);
  await page.goto(`${LOW}&room=espresso-lab&time=12:00&date=2026-12-23`);
  const panel = page.getByRole("region", { name: "Barista station" });
  await panel
    .getByRole("button", { name: "Start a shift" })
    .click({ timeout: 150_000 });
  await completeBaristaShift(panel);
  await expect(panel).toContainText(/Paid \d+ coins and \d+ Hustle XP/);
  await expect
    .poll(() =>
      page.evaluate(() => localStorage.getItem("daydaze-save-v1") ?? ""),
    )
    .toContain('"worked":{"barista":1}');
  expect(errors).toEqual([]);
});

test("Espresso Lab: the shift that reaches a new rank posts a promotion", async ({
  page,
}) => {
  test.setTimeout(330_000);
  const errors = collectErrors(page);
  // two barista shifts already worked: the third reaches Counter hand
  await seedSave(page, {
    shifts: { day: 0, today: 0, worked: { barista: 2 } },
  });
  await page.goto(`${LOW}&room=espresso-lab&time=12:00&date=2026-12-23`);
  const panel = page.getByRole("region", { name: "Barista station" });
  await panel
    .getByRole("button", { name: "Start a shift" })
    .click({ timeout: 150_000 });
  await completeBaristaShift(panel);
  await expect(panel).toContainText(
    "Promoted to Cafe · Counter hand! +50 coins",
  );
  expect(errors).toEqual([]);
});

// Thrift Temple sells only its find of the day (a half-price boutique outfit
// that rotates with the real UTC day; shop-locked dyes are free, #1832), so
// the tests look the find up instead of naming an item.
const thriftDayFind = () => {
  const item = thriftFind(dayOf(Date.now()));
  return { item, label: itemLabel(item) };
};

test("Thrift Temple: buy the find of the day and wear it", async ({ page }) => {
  test.setTimeout(330_000);
  const errors = collectErrors(page);
  const { item, label } = thriftDayFind();
  await seedSave(page, { coins: 500 });
  await page.goto(`${LOW}&room=thrift-temple&time=12:00&date=2026-12-23`);
  await page
    .getByRole("button", { name: "Shop at Thrift Temple" })
    .click({ timeout: 150_000 });
  const shop = page.getByRole("dialog", { name: "Thrift Temple" });
  const row = shop.getByRole("listitem").filter({ hasText: label });
  await row.getByRole("button", { name: "Buy" }).click();
  await expect(row.getByRole("button", { name: "Wear" })).toBeVisible();
  await expect
    .poll(() =>
      page.evaluate(() => localStorage.getItem("daydaze-save-v1") ?? ""),
    )
    .toContain(`"${item.id}"`);
  expect(errors).toEqual([]);
});

test("Thrift Temple: pocketing the find starts a pursuit that can end in jail", async ({
  page,
}) => {
  test.setTimeout(330_000);
  const errors = collectErrors(page);
  const { item, label } = thriftDayFind();
  await page.goto(
    `${LOW}&room=thrift-temple&time=12:00&date=2026-12-23&debug=1`,
  );
  await page
    .getByRole("button", { name: "Shop at Thrift Temple" })
    .click({ timeout: 150_000 });
  const shop = page.getByRole("dialog", { name: "Thrift Temple" });
  await shop.getByRole("button", { name: `Pocket ${label}` }).click();
  const lift = shop.getByRole("region", { name: `Lifting ${label}` });
  // the clerk faces the floor one turn in six, and not this one
  await expect(lift.getByRole("list", { name: "Who's looking" })).toContainText(
    "away",
  );
  await lift.getByRole("button", { name: "Pocket it" }).click();
  await lift.getByRole("button", { name: "Walk out" }).click();
  await expect(shop.getByRole("status")).toContainText("You walked out with");
  await lift.getByRole("button", { name: "Back to the shelves" }).click();
  const row = shop.getByRole("listitem").filter({ hasText: label });
  await expect(row.getByRole("button", { name: "Wear" })).toBeVisible();
  await expect
    .poll(() =>
      page.evaluate(() => localStorage.getItem("daydaze-save-v1") ?? ""),
    )
    .toContain(`"stolen":{"${item.id}":"thrift-store"}`);
  await expect(
    page.getByRole("status", { name: "Wanted level" }),
  ).toContainText("2 of 5 stars");
  await shop.getByRole("button", { name: "Close", exact: true }).click();
  await page.getByRole("button", { name: "Go to City", exact: true }).click();
  await expect(roomTitle(page)).toHaveText("City Jail, Block C", {
    timeout: 150_000,
  });
  await expect(page.getByRole("timer")).toContainText("Time left:");
  await expect(page.getByRole("status", { name: "Wanted level" })).toHaveCount(
    0,
  );
  expect(errors).toEqual([]);
});

test("the Coconut Grove pours a drink and seats the player by the fire", async ({
  page,
}) => {
  test.setTimeout(330_000);
  const errors = collectErrors(page);
  await page.goto(`${LOW}&room=tiki-bar&adult=1`);
  await page
    .getByRole("button", { name: "Have a drink" })
    .click({ timeout: 150_000 });
  // a drink absorbs over minutes (game/effects/buzz.ts): the meter creeps up
  await expect
    .poll(async () => Number(await canvasOf(page).getAttribute("data-buzz")), {
      timeout: 60_000,
    })
    .toBeGreaterThan(0);
  await page.getByRole("button", { name: "Take a seat" }).click();
  await expect(canvasOf(page)).toHaveAttribute("data-seated", /tiki-/, {
    timeout: 120_000,
  });
  expect(errors).toEqual([]);
});

test("Kamayan Hall's cook-off: eight plates against Tita Baby pay a prize", async ({
  page,
}) => {
  const errors = collectErrors(page);
  await page.goto(`${STILL}&room=kamayan-hall&time=12:00&date=2026-12-23`);
  await page
    .getByRole("button", { name: "Cook against Tita Baby" })
    .click({ timeout: 150_000 });
  const rival = page.getByRole("region", { name: "Rival" });
  await expect(rival).toContainText(/Tita Baby scored \d+/);
  const kitchen = page.getByRole("region", { name: "Cook-off" });
  // an ingredient goes into the wok on the stove
  await kitchen.getByRole("button", { name: "Pork" }).click();
  await expect(canvasOf(page)).toHaveAttribute("data-cook-pieces", "1");
  const plate = kitchen.getByRole("button", { name: "Plate it" });
  for (let i = 0; i < 8; i++) await plate.click();
  await expect(rival).toContainText("They take it this time.");
  await expect(page.getByRole("status", { name: "Prize" })).toContainText(
    "Cook-off",
  );
  expect(errors).toEqual([]);
});

test("the Back Room deals Crazy Eights with Odette", async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto(`${STILL}&room=back-room`);
  await page
    .getByRole("button", { name: "Deal in with Odette" })
    .click({ timeout: 150_000 });
  const table = page.getByRole("region", { name: "Crazy Eights" });
  await expect(table).toContainText("Odette holds 5");
  await table.getByRole("button", { name: "Draw" }).click();
  await expect(table.getByRole("status")).toContainText(/Odette (draws|plays)/);
  await table.getByRole("button", { name: "Fold" }).click();
  await expect(
    page.getByRole("button", { name: "Deal in with Odette" }),
  ).toBeVisible();
  expect(errors).toEqual([]);
});

test("the Back Room pours a drink and seats the player at the bar", async ({
  page,
}) => {
  test.setTimeout(330_000);
  const errors = collectErrors(page);
  await page.goto(`${LOW}&room=back-room&adult=1`);
  await page
    .getByRole("button", { name: "Have a drink" })
    .click({ timeout: 150_000 });
  // a drink absorbs over minutes (game/effects/buzz.ts): the meter creeps up
  await expect
    .poll(async () => Number(await canvasOf(page).getAttribute("data-buzz")), {
      timeout: 60_000,
    })
    .toBeGreaterThan(0);
  await page.getByRole("button", { name: "Take a seat" }).click();
  await expect(canvasOf(page)).toHaveAttribute("data-seated", /back-/, {
    timeout: 120_000,
  });
  expect(errors).toEqual([]);
});

test("Rewind Video opens Throwback Trivia at the counter", async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto(`${STILL}&room=video-store`);
  await page
    .getByRole("button", { name: "Play Throwback Trivia at the counter" })
    .click({ timeout: 150_000 });
  await expect(
    page.getByRole("dialog", { name: "Throwback Trivia" }),
  ).toBeVisible();
  expect(errors).toEqual([]);
});

// NPC bodies are solid: a walk target behind a standing NPC stops short, and
// a path around them gets through. `target` sets the dev walker's goal and
// waits for the walk to finish (the walker clears its target on arrival or
// when blocked).
test("NPCs physically block the player in a venue", async ({ page }) => {
  test.setTimeout(480_000);
  await page.setViewportSize({ width: 720, height: 480 });
  const errors = collectErrors(page);
  await page.goto(`${LOW}&room=video-store&time=13:00&debug=1`);
  const canvas = canvasOf(page);
  await expect
    .poll(async () => Number(await canvas.getAttribute("data-npc-bodies")), {
      timeout: 240_000,
    })
    .toBeGreaterThanOrEqual(7);
  await placeInCity(page, [-0.8, 0.1]);
  const target = async (point: readonly [number, number]) => {
    await page.evaluate((p) => {
      const probe: unknown = Reflect.get(window, "__dd");
      if (typeof probe !== "object" || probe === null)
        throw new Error("no dev probe");
      const player: unknown = Reflect.get(probe, "player");
      if (typeof player !== "object" || player === null)
        throw new Error("no player");
      const walker: unknown = Reflect.get(player, "walk");
      if (typeof walker !== "object" || walker === null)
        throw new Error("no walker");
      Reflect.set(walker, "target", p);
    }, point);
    await page.waitForFunction(() => {
      const probe: unknown = Reflect.get(window, "__dd");
      if (typeof probe !== "object" || probe === null) return false;
      const player: unknown = Reflect.get(probe, "player");
      if (typeof player !== "object" || player === null) return false;
      const walker: unknown = Reflect.get(player, "walk");
      return (
        typeof walker === "object" &&
        walker !== null &&
        Reflect.get(walker, "target") === null
      );
    });
  };
  await target([-0.8, -1.4]);
  const stopped = Number(await canvas.getAttribute("data-player-z"));
  expect(stopped).toBeGreaterThan(-0.45);
  expect(stopped).toBeLessThan(0.1);
  await target([0.1, stopped]);
  await target([0.1, -1.4]);
  await expect
    .poll(async () => Number(await canvas.getAttribute("data-player-z")))
    .toBeLessThan(-1.2);
  expect(errors).toEqual([]);
});

test("fetches Velvet Room Meshy models without warnings and cleans up on room change", async ({
  page,
}) => {
  const errors = collectErrors(page);
  const warnings: string[] = [];
  page.on("console", (m) => {
    if (
      m.type() === "warning" &&
      m.text().includes("asset could not be loaded")
    )
      warnings.push(m.text());
  });
  const models = new Map<string, number>();
  page.on("response", (res) => {
    const match = /\/models\/meshy\/velvet-room\/([^/]+\.glb)(?:\?|$)/.exec(
      res.url(),
    );
    if (match?.[1]) models.set(match[1], res.status());
  });
  await page.goto(`${STILL}&room=velvet-room&debug=1`);
  await expect(roomTitle(page)).toHaveText("The Velvet Room", {
    timeout: 150_000,
  });
  await expect(page.locator("canvas")).toHaveAttribute("data-frames", "10", {
    timeout: 150_000,
  });
  for (const name of [
    "black-cherry-salon.glb",
    "champagne-eclipse.glb",
    "smoke-and-amber.glb",
  ]) {
    expect(models.get(name), `${name} HTTP status`).toBe(200);
  }
  await page.getByRole("button", { name: "Go to Plaza" }).click();
  await expect(roomTitle(page)).toHaveText("Daydaze Plaza", {
    timeout: 150_000,
  });
  expect(warnings).toEqual([]);
  expect(errors).toEqual([]);
});

test("the debug buttons move the player between rooms", async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto(`${VELVET}&debug=1`);
  await expect(roomTitle(page)).toHaveText("The Velvet Room");
  await page.getByRole("button", { name: "Go to Plaza" }).click();
  await expect(roomTitle(page)).toHaveText("Daydaze Plaza");
  await page.getByRole("button", { name: "Go to Velvet Room" }).click();
  await expect(roomTitle(page)).toHaveText("The Velvet Room");
  expect(errors).toEqual([]);
});

test("the Water Park loads with the swimsuit on", async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto(`${VELVET}&debug=1`);
  await expect(roomTitle(page)).toHaveText("The Velvet Room");
  const view = page.getByRole("img", { name: "3D room view" });
  await expect(view).toHaveAttribute("data-wearing", "outfit");
  await page.getByRole("button", { name: "Go to Water Park" }).click();
  await expect(roomTitle(page)).toHaveText("The Water Park");
  await expect(view).toHaveAttribute("data-wearing", "bikini");
  expect(errors).toEqual([]);
});

test("the debug panel is hidden without the flag", async ({ page }) => {
  await page.goto(VELVET);
  await expect(roomTitle(page)).toBeVisible();
  await expect(page.getByRole("button", { name: "Go to Plaza" })).toHaveCount(
    0,
  );
});

test("the Amusement Park opens from the debug panel and renders its rides", async ({
  page,
}) => {
  const errors = collectErrors(page);
  await page.goto(`${VELVET}&debug=1`);
  await expect(roomTitle(page)).toHaveText("The Velvet Room");
  await page.getByRole("button", { name: "Go to Amusement Park" }).click();
  await expect(roomTitle(page)).toHaveText("Amusement Park");
  await expect(page.getByRole("img", { name: "3D room view" })).toBeVisible();
  // the scene draws its frames, so the rides and midway have rendered
  await expect(canvasOf(page)).toHaveAttribute("data-frames", /[3-9]|10/, {
    timeout: 120_000,
  });
  expect(errors).toEqual([]);
});

test("a coaster ride seats the doll, runs the loop and steps it back off", async ({
  page,
}) => {
  test.setTimeout(330_000);
  const errors = collectErrors(page);
  // ?ride=coaster boards at once; the frame loop stays live so the ride can run
  await page.goto(`${LOW}&room=amusement-park&ride=coaster`);
  // a coaster lap takes 22 s of scene time; a slow SwiftShader frame can
  // skip right past "riding", so wait on the count of rides finished
  await expect(canvasOf(page)).toHaveAttribute("data-ridden", "1", {
    timeout: 240_000,
  });
  await expect(canvasOf(page)).toHaveAttribute("data-ride-state", "idle", {
    timeout: 60_000,
  });
  expect(errors).toEqual([]);
});

test("she sets off, turns and arrives with their clips on a short trip", async ({
  page,
}) => {
  test.setTimeout(330_000);
  const errors = collectErrors(page);
  await page.goto(`${LOW}&room=city&view=full`);
  const view = page.getByRole("img", { name: "3D room view" });
  await expect(view).toHaveAttribute("data-frames", "10", { timeout: 150_000 });
  await expect(view).toHaveAttribute("data-player-x", /-?\d/);
  // a click a few meters off, to her side: she turns or sets off (a slow
  // software renderer's long frames can class the pivot as a turn back)...
  await page.mouse.click(960, 500);
  await expect(view).toHaveAttribute(
    "data-loco",
    /^(start-walk-f|turn-left|turn-right|turn-180)$/,
    { timeout: 60_000 },
  );
  // ...and stops with the arrival clip
  await expect(view).toHaveAttribute("data-loco", "stop-walk-f", {
    timeout: 120_000,
  });
  expect(errors).toEqual([]);
});

test("the El: ride from Downtown's stairs to Chinatown and step off at its stairs @city", async ({
  page,
}) => {
  test.setTimeout(330_000);
  const errors = collectErrors(page);
  // the timetable at twenty times speed, standing at the foot of Downtown's stairs
  await page.goto(`${LOW}&room=city&at=28,9.5&elspeed=20`);
  const view = page.getByRole("img", { name: "3D room view" });
  await expect(view).toHaveAttribute("data-frames", "10", { timeout: 150_000 });
  await (
    await dockAction(page, "Ride the El to Chinatown and Koreatown")
  ).click();
  // ("Riding to ..." shows only while the train runs, at twenty times speed:
  // a slow runner can miss it, so the player's position is the proof)
  // the train carries her east; she steps off at Chinatown's stairs
  await expect
    .poll(async () => Number(await view.getAttribute("data-player-x")), {
      timeout: 120_000,
    })
    .toBeGreaterThan(300);
  await dockAction(page, "Ride the El to Downtown", 60_000);
  expect(errors).toEqual([]);
});

test("the Dance mood opens a move picker, and the picked move plays", async ({
  page,
}) => {
  const errors = collectErrors(page);
  await page.goto(VELVET);
  const canvas = canvasOf(page);
  await expect(canvas).toHaveAttribute("data-dance", "none");
  await page.getByRole("radio", { name: "Dance", exact: true }).click();
  await expect(canvas).toHaveAttribute("data-dance", "groove");
  const picker = page.getByRole("radiogroup", { name: "Dance move" });
  await picker.getByRole("radio", { name: "Body roll" }).click();
  await expect(canvas).toHaveAttribute("data-dance", "body-roll");
  expect(errors).toEqual([]);
});

test("the Dance picker groups its moves by style, and a Breaking move loads its pack", async ({
  page,
}) => {
  const errors = collectErrors(page);
  const packs: string[] = [];
  page.on("request", (r) => {
    if (/\/models\/doll\/anims-dance3\.glb/.test(r.url())) packs.push(r.url());
  });
  await page.goto(VELVET);
  const canvas = canvasOf(page);
  await page.getByRole("radio", { name: "Dance", exact: true }).click();
  const styles = page.getByRole("radiogroup", { name: "Dance style" });
  const moves = page.getByRole("radiogroup", { name: "Dance move" });
  // it opens on the style of the move in play, not on every dance at once
  await expect(styles.getByRole("radio", { name: "Club" })).toBeChecked();
  await expect(moves.getByRole("radio", { name: "Head spin" })).toHaveCount(0);
  await styles.getByRole("radio", { name: "Breaking" }).click();
  await moves.getByRole("radio", { name: "Head spin", exact: true }).click();
  await expect(canvas).toHaveAttribute("data-dance", "headspin");
  // the clip lives in the on-demand dance3 pack: asking for it fetches it
  await expect.poll(() => packs.length).toBeGreaterThan(0);
  expect(errors).toEqual([]);
});

test("the Dance panel's emote row plays a social clip, and the doll loads its pack", async ({
  page,
}) => {
  const errors = collectErrors(page);
  const packs: string[] = [];
  page.on("request", (r) => {
    if (/\/models\/doll\/anims-social\.glb/.test(r.url())) packs.push(r.url());
  });
  await page.goto(VELVET);
  const canvas = canvasOf(page);
  await page.getByRole("radio", { name: "Dance", exact: true }).click();
  const emotes = page.getByRole("radiogroup", { name: "Emote" });
  await emotes.getByRole("radio", { name: "Hello" }).click();
  await expect(canvas).toHaveAttribute("data-dance", "greet");
  // the clip lives in the on-demand social pack: asking for it fetches it
  await expect.poll(() => packs.length).toBeGreaterThan(0);
  expect(errors).toEqual([]);
});

test("the emote row has Laughing, Whisper and Phone call, and a whisper plays its clip", async ({
  page,
}) => {
  const errors = collectErrors(page);
  await page.goto(VELVET);
  const canvas = canvasOf(page);
  await page.getByRole("radio", { name: "Dance", exact: true }).click();
  const emotes = page.getByRole("radiogroup", { name: "Emote" });
  for (const name of ["Laughing", "Phone call"])
    await expect(emotes.getByRole("radio", { name })).toBeVisible();
  await emotes.getByRole("radio", { name: "Whisper" }).click();
  await expect(canvas).toHaveAttribute("data-dance", "talk-secret");
  expect(errors).toEqual([]);
});

test("a pair stands talking on the sidewalk by the city's spawn", async ({
  page,
}) => {
  test.setTimeout(330_000);
  const errors = collectErrors(page);
  // pinned to midday: by night the pair has gone home (chatGroupOut)
  await page.goto(`${LOW}&room=city&time=12:00`);
  const canvas = canvasOf(page);
  await expect(canvas).toHaveAttribute("data-frames", "10", {
    timeout: 240_000,
  });
  // the groups nearest her are picked once a second
  await expect(canvas).toHaveAttribute("data-chat-groups", /^[1-9]/, {
    timeout: 60_000,
  });
  expect(errors).toEqual([]);
});

test("walking the sidewalk, her foot catches: she trips, is held a moment, then walks on", async ({
  page,
}) => {
  test.setTimeout(330_000);
  const errors = collectErrors(page);
  // ?trip=3: the first trip comes after three meters of sidewalk, not hundreds
  await page.goto(`${LOW}&room=city&at=-6,7.6&trip=3`);
  const canvas = canvasOf(page);
  await expect(canvas).toHaveAttribute("data-frames", "10", {
    timeout: 240_000,
  });
  await page.keyboard.down("KeyD");
  await expect(canvas).toHaveAttribute(
    "data-reaction",
    /^(trip|stumble|trip-fall)$/,
    { timeout: 120_000 },
  );
  await page.keyboard.up("KeyD");
  // the reaction is over and she is free again
  await expect(canvas).not.toHaveAttribute("data-reaction", /.+/, {
    timeout: 120_000,
  });
  expect(errors).toEqual([]);
});

test("stepping out in front of a car too close to stop: she is knocked down and gets back up", async ({
  page,
}) => {
  test.setTimeout(330_000);
  const errors = collectErrors(page);
  // midday on the avenue by the spawn, where traffic is moving
  await page.goto(`${LOW}&room=city&time=12:00&debug=1`);
  const canvas = canvasOf(page);
  await expect(canvas).toHaveAttribute("data-frames", "10", {
    timeout: 240_000,
  });
  // into the lane 5 m ahead of a car going over 5 m/s: too close and too
  // fast for a mere bump (retried while every car near
  // her waits at a light)
  await expect
    .poll(
      () =>
        page.evaluate(() => {
          const stepOut: unknown = Reflect.get(window, "daydazeStepOut");
          return (
            typeof stepOut === "function" &&
            Reflect.apply(stepOut, window, [5]) === true
          );
        }),
      { timeout: 120_000, intervals: [2_000] },
    )
    .toBe(true);
  await expect(canvas).toHaveAttribute(
    "data-car-hit",
    /^(knockdown|hard-fall)$/,
    { timeout: 60_000 },
  );
  await expect(canvas).toHaveAttribute(
    "data-reaction",
    /^(trip-fall|hard-landing|get-up)$/,
    { timeout: 30_000 },
  );
  // and up again, free to walk
  await expect(canvas).not.toHaveAttribute("data-reaction", /.+/, {
    timeout: 120_000,
  });
  expect(errors).toEqual([]);
});

test("knocking a walker down with your car raises police heat", async ({
  page,
}) => {
  test.setTimeout(330_000);
  const errors = collectErrors(page);
  await page.goto(`${LOW}&room=city&time=12:00&debug=1`);
  const canvas = canvasOf(page);
  await expect(canvas).toHaveAttribute("data-frames", "10", {
    timeout: 240_000,
  });
  await expect(canvas).toHaveAttribute("data-heat", "0");
  // Stand beside the nearest walker first: on the CPU renderer the street clock
  // lags (Pedestrians.tsx holds walkers through slow frames), so waiting for
  // one to walk within reach only worked when one happened to start near the
  // spawn (#2297).
  const beside = await page.evaluate(() => {
    const spot: unknown = Reflect.get(window, "daydazeWalkerSpot");
    const at: unknown =
      typeof spot === "function" ? Reflect.apply(spot, window, []) : null;
    return at;
  });
  if (
    !Array.isArray(beside) ||
    typeof beside[0] !== "number" ||
    typeof beside[1] !== "number"
  )
    throw new Error("no walker is out to knock down");
  // she may be nudged off the walker's own spot, so match it loosely
  await placeInCity(page, [beside[0], beside[1]], -1);
  // the walker nearest her, hit as by her car at city speed
  await expect
    .poll(
      () =>
        page.evaluate(() => {
          const knock: unknown = Reflect.get(window, "daydazeKnockWalker");
          return typeof knock === "function"
            ? Number(Reflect.apply(knock, window, [9]))
            : -1;
        }),
      { timeout: 120_000, intervals: [2_000] },
    )
    .toBeGreaterThanOrEqual(0);
  await expect(canvas).toHaveAttribute("data-walker-hit", /^\d+$/);
  // heat is written from the pursuit's frame loop, which is gated and runs
  // only a few frames a second on the CPU renderer: the default 5 s is too short
  await expect(canvas).not.toHaveAttribute("data-heat", "0", {
    timeout: 60_000,
  });
  expect(errors).toEqual([]);
});

test("drinks in the Velvet Room raise the buzz, and three in the view sways", async ({
  page,
}) => {
  await page.goto(`${VELVET}&adult=1&debug=1`);
  const canvas = canvasOf(page);
  await expect(canvas).toHaveAttribute("data-buzz", "0.00");
  const drink = page.getByRole("button", { name: "Have a drink" });
  await drink.click();
  const later = page.getByRole("button", { name: "Debug: a minute later" });
  await later.click();
  await expect
    .poll(async () => Number(await canvas.getAttribute("data-buzz")))
    .toBeGreaterThan(0);
  // one cocktail only warms the colors: the sway starts near 0.06 BAC
  await expect(canvas).toHaveAttribute("data-sway", "0");
  await drink.click();
  await drink.click();
  await later.click();
  await later.click();
  // full effects are the default, so the sway is on without reduced motion
  await expect(canvas).not.toHaveAttribute("data-sway", "0");
});

test.describe("with reduced motion", () => {
  test.use({ reducedMotion: "reduce" });

  test("the drunk sway is off, but the buzz still shows", async ({ page }) => {
    await page.goto(`${VELVET}&adult=1&debug=1`);
    const canvas = canvasOf(page);
    const drink = page.getByRole("button", { name: "Have a drink" });
    for (let i = 0; i < 3; i++) await drink.click();
    const later = page.getByRole("button", { name: "Debug: a minute later" });
    for (let i = 0; i < 2; i++) await later.click();
    await expect
      .poll(async () => Number(await canvas.getAttribute("data-buzz")))
      .toBeGreaterThan(0);
    await expect(canvas).toHaveAttribute("data-sway", "0");
  });
});

test("Glow Bowl: start a game, bowl a ball, and the scoreboard counts it", async ({
  page,
}) => {
  const errors = collectErrors(page);
  // live frames: the roll plays back in the scene before it's scored
  await page.goto(`${LOW}&room=bowling`);
  await expect(canvasOf(page)).toHaveAttribute("data-frames", "10");
  const panel = page.getByRole("region", { name: "Bowling" });
  await panel.getByRole("button", { name: "Bowl a game" }).click();
  await panel.getByRole("button", { name: "Aim" }).click();
  await panel.getByRole("button", { name: "Lock aim" }).click();
  await panel.getByRole("button", { name: "Bowl!" }).click();
  await expect(panel.getByRole("status")).toHaveText(
    /pins?|Strike|Spare|Gutter/,
    { timeout: 120_000 },
  );
  const board = page.getByRole("table", { name: "Scoreboard" });
  await expect(board.getByRole("cell").first()).not.toHaveText("");
  await panel.getByRole("button", { name: "Leave the lane" }).click();
  await expect(
    panel.getByRole("button", { name: "Bowl a game" }),
  ).toBeVisible();
  expect(errors).toEqual([]);
});

test("Lagoon Links: start a round, putt, and the card counts the stroke", async ({
  page,
}) => {
  const errors = collectErrors(page);
  await page.goto(`${LOW}&room=mini-golf`);
  await expect(canvasOf(page)).toHaveAttribute("data-frames", "10");
  const panel = page.getByRole("region", { name: "Mini golf" });
  await panel.getByRole("button", { name: "Play a round" }).click();
  await expect(panel.getByRole("status")).toHaveText(/Hole 1/);
  await panel.getByRole("button", { name: "Aim left" }).click();
  await panel.getByRole("button", { name: "Putt" }).click();
  await panel.getByRole("button", { name: "Hit!" }).click();
  // the putt plays out, then the card shows one stroke on the first hole
  const card = page.getByRole("table", { name: "Score card" });
  await expect(card.getByRole("row", { name: /You/ })).toContainText("1", {
    timeout: 120_000,
  });
  await panel.getByRole("button", { name: "Leave the course" }).click();
  await expect(
    panel.getByRole("button", { name: "Play a round" }),
  ).toBeVisible();
  expect(errors).toEqual([]);
});

// [room, panel region, start button, first step, second step, scored text]
for (const [room, region, start, first, second, done] of [
  ["dome", "Hot Shots", "Start the clock", "Aim", "Shoot!", /pts/],
  [
    "stadium",
    "Penalties",
    "Take penalties",
    "Pick your spot",
    "Strike!",
    /[●✕]/,
  ],
] as const) {
  test(`${room}: start the game, take a shot, and it's scored`, async ({
    page,
  }) => {
    const errors = collectErrors(page);
    await page.goto(`${LOW}&room=${room}`);
    await expect(canvasOf(page)).toHaveAttribute("data-frames", "10");
    const panel = page.getByRole("region", { name: region });
    await panel.getByRole("button", { name: start }).click();
    await panel.getByRole("button", { name: first }).click();
    await panel.getByRole("button", { name: second }).click();
    // the shot plays out in the scene, then the panel calls it
    await expect(panel.getByRole("status")).not.toBeEmpty({ timeout: 120_000 });
    await expect(panel.getByLabel(/Score|Kicks/)).toHaveText(done);
    expect(errors).toEqual([]);
  });
}

test("stadium: five penalties end in a prize card that pays coins", async ({
  page,
}) => {
  test.setTimeout(600_000);
  const errors = collectErrors(page);
  await page.goto(`${LOW}&room=stadium`);
  await expect(canvasOf(page)).toHaveAttribute("data-frames", "10");
  const panel = page.getByRole("region", { name: "Penalties" });
  await panel.getByRole("button", { name: "Take penalties" }).click();
  for (let kick = 0; kick < 5; kick++) {
    await panel.getByRole("button", { name: "Pick your spot" }).click();
    await panel.getByRole("button", { name: "Strike!" }).click();
    await expect(
      panel.getByRole("button", {
        name: kick < 4 ? "Pick your spot" : "Go again",
      }),
    ).toBeVisible({ timeout: 120_000 });
  }
  const prize = page.getByRole("status", { name: "Prize" });
  await expect(prize).toContainText("Penalties");
  await expect(prize).toContainText("New personal best!");
  // a first game pays its grade plus the personal-best bonus
  await expect(page.getByLabel(/coins$/)).not.toHaveText("100 coins");
  expect(errors).toEqual([]);
});

test("Pulse: dance through a dance-off and the floor pays a prize", async ({
  page,
}) => {
  test.setTimeout(240_000);
  const errors = collectErrors(page);
  // the clock holds 2 s into a dance-off until the player dances, so a slow
  // load can't miss it
  await page.goto(`${STILL}&room=pulse&danceoff=2`);
  const call = page.getByRole("region", { name: "Dance-off" });
  await expect(call).toContainText("Press Dance to join: 0:28 left");
  await page.getByRole("radio", { name: "Dance", exact: true }).click();
  // no check for "Keep dancing": the click can return after the 30 s window
  // on a slow runner, but dancing began at the click, so the prize still pays
  const prize = page.getByRole("status", { name: "Prize" });
  // one assertion: the prize toast is transient, so two could straddle its end
  await expect(prize).toContainText(/Dance-off[\s\S]*s on the floor/, {
    timeout: 90_000,
  });
  expect(errors).toEqual([]);
});

test("the marina: cast, strike, and the catch is called", async ({ page }) => {
  test.setTimeout(300_000);
  const errors = collectErrors(page);
  const fishAudio = new Set<string>();
  page.on("request", (request) => {
    const path = new URL(request.url()).pathname;
    if (path.startsWith("/audio/fish-")) fishAudio.add(path);
  });
  await seedSave(page, { fishJournal: { marina: { Sardine: 0.2 } } });
  await page.goto(`${LOW}&room=marina`);
  await expect(canvasOf(page)).toHaveAttribute("data-frames", "10");
  const panel = page.getByRole("region", { name: "Fishing" });
  await expect(panel).toContainText("Species discovered: 1/");
  await panel.getByRole("button", { name: "Fishing journal" }).click();
  const journal = page.getByRole("dialog", { name: "Collections" });
  await expect(
    journal.getByRole("button", { name: "Fishing", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await expect(
    journal.getByText("Best 0.2 kg", { exact: false }),
  ).toBeVisible();
  await journal.getByRole("button", { name: "Close", exact: true }).click();
  await panel.getByRole("button", { name: "Go fishing" }).click();
  await castOnce(panel);
  await expect
    .poll(() =>
      ["cast", "lure", "reel"].every((id) =>
        fishAudio.has(`/audio/fish-${id}.ogg`),
      ),
    )
    .toBe(true);
  await panel.getByRole("button", { name: "Reel in and leave" }).click();
  await expect(panel.getByRole("button", { name: "Go fishing" })).toBeVisible();
  expect(errors).toEqual([]);
});

test("Marina Derby: low-tier budget with six NPCs, enter, fish and place", async ({
  page,
}) => {
  test.setTimeout(360_000);
  const errors = collectErrors(page);
  await seedSave(page, { coins: 100 });
  await page.goto(`${LOW}&room=marina&contest=marina-derby`);
  await expect(canvasOf(page)).toHaveAttribute("data-frames", "10");

  // Low-tier render budget check while the harbormaster + 5 anglers are active.
  await page.waitForFunction(() => Reflect.get(window, "__dd") !== undefined);
  const budget = await page.evaluate(() => {
    const dd: unknown = Reflect.get(window, "__dd");
    if (typeof dd !== "object" || dd === null) {
      throw new Error("missing __dd");
    }
    const renderer: unknown = Reflect.get(dd, "renderer");
    if (typeof renderer !== "object" || renderer === null) {
      throw new Error("missing __dd.renderer");
    }
    const info: unknown = Reflect.get(renderer, "info");
    if (typeof info !== "object" || info === null) {
      throw new Error("missing __dd.renderer.info");
    }
    const render: unknown = Reflect.get(info, "render");
    if (typeof render !== "object" || render === null) {
      throw new Error("missing __dd.renderer.info.render");
    }
    const calls: unknown = Reflect.get(render, "calls");
    const triangles: unknown = Reflect.get(render, "triangles");
    return {
      calls: typeof calls === "number" ? calls : -1,
      triangles: typeof triangles === "number" ? triangles : -1,
    };
  });
  expect(budget.calls).toBeGreaterThanOrEqual(0);
  expect(budget.calls).toBeLessThan(250);
  expect(budget.triangles).toBeGreaterThanOrEqual(0);
  expect(budget.triangles).toBeLessThan(600_000);

  // Open Derby tab, enter the derby, verify data-derby="entered".
  await page.getByRole("tab", { name: "Derby" }).click();
  const derbyPanel = page.getByRole("region", { name: "Marina Derby" });
  await expect(derbyPanel).toHaveAttribute("data-derby", "open");
  await derbyPanel.getByRole("button", { name: /^Enter / }).click();
  await expect(derbyPanel).toHaveAttribute("data-derby", "entered");

  // Switch back to Fishing and complete a 5-cast trip.
  await page.getByRole("tab", { name: "Fishing" }).click();
  const fishingPanel = page.getByRole("region", { name: "Fishing" });
  await fishingPanel.getByRole("button", { name: "Go fishing" }).click();
  const actionBtn = fishingPanel.getByRole("button", {
    name: /^(Cast|Strike!)$/,
  });
  const goFishingBtn = fishingPanel.getByRole("button", { name: "Go fishing" });
  await expect(async () => {
    if (await goFishingBtn.isVisible()) return;
    if (await actionBtn.isVisible()) await actionBtn.click({ timeout: 15_000 });
    throw new Error("derby fishing trip still running");
  }).toPass({ timeout: 240_000, intervals: [300] });

  // Verify Derby result card reports done + a valid 1-6 placing.
  await page.getByRole("tab", { name: "Derby" }).click();
  await expect(derbyPanel).toHaveAttribute("data-derby", "done");
  await expect(derbyPanel).toHaveAttribute("data-derby-place", /^[1-6]$/);
  expect(errors).toEqual([]);
});

test("the boardwalk pier: cast and leave fishing", async ({ page }) => {
  test.setTimeout(300_000);
  const errors = collectErrors(page);
  await page.goto(`${LOW}&room=city`);
  // the city's first compile on SwiftShader can exceed the default 60s expect timeout
  await expect(canvasOf(page)).toHaveAttribute("data-frames", "10", {
    timeout: 150_000,
  });
  await page.getByRole("button", { name: "Fishing", exact: true }).click();
  const panel = page.getByRole("region", { name: "Fishing" });
  await panel.getByRole("button", { name: "Go fishing" }).click();
  await castOnce(panel);
  await panel.getByRole("button", { name: "Reel in and leave" }).click();
  await expect(panel.getByRole("button", { name: "Go fishing" })).toBeVisible();
  expect(errors).toEqual([]);
});

test("sunny acres farm: cast and leave fishing", async ({ page }) => {
  test.setTimeout(300_000);
  const errors = collectErrors(page);
  await page.goto(`${LOW}&room=farm`);
  await expect(canvasOf(page)).toHaveAttribute("data-frames", "10");
  await page
    .getByRole("group", { name: "Games here" })
    .getByRole("button", { name: "Fishing", exact: true })
    .click();
  const panel = page.getByRole("region", { name: "Fishing" });
  await panel.getByRole("button", { name: "Go fishing" }).click();
  await castOnce(panel);
  await panel.getByRole("button", { name: "Reel in and leave" }).click();
  await expect(panel.getByRole("button", { name: "Go fishing" })).toBeVisible();
  expect(errors).toEqual([]);
});

test("larkspur forest trail: cast and leave fishing", async ({ page }) => {
  test.setTimeout(300_000);
  const errors = collectErrors(page);
  await page.goto(`${LOW}&room=forest`);
  await expect(canvasOf(page)).toHaveAttribute("data-frames", "10");
  const panel = page.getByRole("region", { name: "Fishing" });
  await panel.getByRole("button", { name: "Go fishing" }).click();
  await castOnce(panel);
  await panel.getByRole("button", { name: "Reel in and leave" }).click();
  await expect(panel.getByRole("button", { name: "Go fishing" })).toBeVisible();
  expect(errors).toEqual([]);
});

test("open water: cast and leave fishing", async ({ page }) => {
  test.setTimeout(300_000);
  const errors = collectErrors(page);
  await page.goto(`${LOW}&room=open-water`);
  await expect(canvasOf(page)).toHaveAttribute("data-frames", "10");
  await page
    .getByRole("group", { name: "Games here" })
    .getByRole("button", { name: "Fishing", exact: true })
    .click();
  const panel = page.getByRole("region", { name: "Fishing" });
  await panel.getByRole("button", { name: "Go fishing" }).click();
  await castOnce(panel);
  await panel.getByRole("button", { name: "Reel in and leave" }).click();
  await expect(panel.getByRole("button", { name: "Go fishing" })).toBeVisible();
  expect(errors).toEqual([]);
});

test("Starlight yacht: board at the marina, cruise, dance and return", async ({
  page,
}) => {
  test.setTimeout(360_000);
  const errors = collectErrors(page);
  await page.goto(`${LOW}&room=marina`);
  await expect(roomTitle(page)).toHaveText("Starboard Marina", {
    timeout: 150_000,
  });
  const view = canvasOf(page);
  await expect(view).toHaveAttribute("data-frames", "10", { timeout: 120_000 });

  // Walk forward down the dock to the gangway portal
  await page.keyboard.down("KeyW");
  await expect(roomTitle(page)).toHaveText("Starlight Yacht Party", {
    timeout: 120_000,
  });
  await page.keyboard.up("KeyW");

  // On the yacht: verify canvas settles and cruise status is tracked
  await expect(view).toHaveAttribute("data-frames", "10", { timeout: 120_000 });
  await expect(view).toHaveAttribute("data-yacht-cruise", /docked|cruising/, {
    timeout: 60_000,
  });

  // Dance on the deck using the mood segmented control
  await page.getByRole("radio", { name: "Dance" }).click();
  await expect(view).toHaveAttribute("data-dance", "groove", {
    timeout: 60_000,
  });

  const bodyRoll = page
    .getByRole("radiogroup", { name: "Dance move" })
    .getByRole("radio", { name: "Body roll", exact: true });
  await expect(bodyRoll).toBeVisible();
  await bodyRoll.click();
  await expect(view).toHaveAttribute("data-dance", "body-roll");

  const mocktail = page.getByRole("button", {
    name: "Have a mocktail",
    exact: true,
  });
  await expect(mocktail).toBeVisible();
  await mocktail.click();
  await expect(
    page.getByRole("status").filter({ hasText: "You sip a Starlight Fizz." }),
  ).toBeVisible();

  // Walk back aft to the stern gangway portal to return to the marina
  await page.keyboard.down("KeyS");
  await expect(roomTitle(page)).toHaveText("Starboard Marina", {
    timeout: 120_000,
  });
  await page.keyboard.up("KeyS");

  expect(errors).toEqual([]);
});

test("the Courtside Club: seven points end in a prize card", async ({
  page,
}) => {
  test.setTimeout(600_000);
  const errors = collectErrors(page);
  await page.goto(`${LOW}&room=courtside`);
  await expect(canvasOf(page)).toHaveAttribute("data-frames", "10");
  const panel = page.getByRole("region", { name: "Tennis" });
  await panel.getByRole("button", { name: "Play a match" }).click();
  // swing whenever the ball's coming; the match ends either way
  const main = panel.getByRole("button", { name: /^(Swing!|Play again)$/ });
  await expect(async () => {
    const label = await main.textContent({ timeout: 1000 });
    if (label === "Play again") return;
    if (await main.isEnabled()) await main.click({ timeout: 1000 });
    throw new Error(`still playing: ${label}`);
  }).toPass({ timeout: 480_000, intervals: [300] });
  await expect(page.getByRole("status", { name: "Prize" })).toContainText(
    "Tennis",
  );
  expect(errors).toEqual([]);
});

test("Mermaid Cove: a Siren Song ends on a wrong note with a prize", async ({
  page,
}) => {
  test.setTimeout(600_000);
  const errors = collectErrors(page);
  await page.goto(`${LOW}&room=mermaid-cove`);
  await expect(canvasOf(page)).toHaveAttribute("data-frames", "10");
  // the singer swims her loop, then rises in the shallows to sing
  await expect(canvasOf(page)).toHaveAttribute("data-singer", "swim");
  const panel = page.getByRole("region", { name: "Siren Song" });
  await panel.getByRole("button", { name: "Sing with the mermaids" }).click();
  await expect(panel.getByRole("status")).toHaveText(/Listen/);
  await expect(canvasOf(page)).toHaveAttribute("data-singer", "idle");
  // sing the pink shell every turn: sooner or later it's the wrong note
  const pink = panel.getByRole("button", { name: "Pink shell" });
  await expect(async () => {
    if (await panel.getByRole("button", { name: "Sing again" }).isVisible())
      return;
    if (await pink.isEnabled()) await pink.click({ timeout: 1000 });
    throw new Error("still singing");
  }).toPass({ timeout: 480_000, intervals: [300] });
  await expect(page.getByRole("status", { name: "Prize" })).toContainText(
    "Siren Song",
  );
  expect(errors).toEqual([]);
});

test("the Park Ice Rink: the ice show starts and its first cue comes", async ({
  page,
}) => {
  const errors = collectErrors(page);
  await page.goto(`${LOW}&room=ice-rink`);
  await expect(canvasOf(page)).toHaveAttribute("data-frames", "10");
  const panel = page.getByRole("region", { name: "Ice show" });
  await panel.getByRole("button", { name: "Skate the program" }).click();
  await panel.getByRole("button", { name: "Now!" }).click();
  // pressed off the cue, or not at all: the first element is called
  await expect(panel.getByRole("status")).toHaveText(
    /: (Stuck it!|Close|Missed)|The judges/,
    {
      timeout: 120_000,
    },
  );
  await panel.getByRole("button", { name: "Leave the ice" }).click();
  await expect(
    panel.getByRole("button", { name: "Skate the program" }),
  ).toBeVisible();
  expect(errors).toEqual([]);
});

test("the Catwalk: Runway Walk starts and its first cue comes", async ({
  page,
}) => {
  const errors = collectErrors(page);
  await page.goto(`${LOW}&room=catwalk`);
  await expect(canvasOf(page)).toHaveAttribute("data-frames", "10");
  const panel = page.getByRole("region", { name: "Runway Walk" });
  await panel.getByRole("button", { name: "Walk the runway" }).click();
  await panel.getByRole("button", { name: "Now!" }).click();
  // pressed off the cue, or not at all: the first cue is called
  await expect(panel.getByRole("status")).toHaveText(
    /: (Stuck it!|Close|Missed)|The judges/,
    { timeout: 120_000 },
  );
  await panel.getByRole("button", { name: "Step off the runway" }).click();
  await expect(
    panel.getByRole("button", { name: "Walk the runway" }),
  ).toBeVisible();
  expect(errors).toEqual([]);
});

test("the Catwalk: the theme shows, and a walk ends in a fit score", async ({
  page,
}) => {
  const errors = collectErrors(page);
  await page.goto(`${LOW}&theme=y2k&room=catwalk`);
  await expect(canvasOf(page)).toHaveAttribute("data-frames", "10");
  const panel = page.getByRole("region", { name: "Runway Walk" });
  await expect(panel).toContainText("This week: Y2K");
  await expect(panel).toContainText(
    /Your outfit: (On theme|Half there|Off theme)/,
  );
  await panel.getByRole("button", { name: "Walk the runway" }).click();
  // the 18 s program ends on its own; the crowd's verdict and fit follow
  const result = panel.locator("[data-fit-score]");
  await expect(result).toHaveAttribute("data-fit-score", /^\d+$/, {
    timeout: 120_000,
  });
  await expect(result).toContainText(/Fit \d+ · [SABC]/);
  await expect(result).toContainText("Slay");
  expect(errors).toEqual([]);
});

test("the Aquarium: the seal show starts and Pepper's first trick is called", async ({
  page,
}) => {
  const errors = collectErrors(page);
  await page.goto(`${LOW}&room=aquarium`);
  await expect(canvasOf(page)).toHaveAttribute("data-frames", "10");
  const panel = page.getByRole("region", { name: "Seal show" });
  await panel.getByRole("button", { name: "Start the seal show" }).click();
  await panel.getByRole("button", { name: "Now!" }).click();
  // however late the click lands, an element is called (or the show ends)
  await expect(panel.getByRole("status")).toHaveText(
    /: (Stuck it!|Close|Missed)|The judges/,
    {
      timeout: 120_000,
    },
  );
  await panel.getByRole("button", { name: "End the show" }).click();
  await expect(
    panel.getByRole("button", { name: "Start the seal show" }),
  ).toBeVisible();
  expect(errors).toEqual([]);
});

test("the museum: the guide reads an exhibit's plaque and moves on", async ({
  page,
}) => {
  const errors = collectErrors(page);
  await page.goto(`${LOW}&room=museum`);
  await expect(roomTitle(page)).toHaveText("Museo ng Little Manila");
  const guide = page.getByRole("region", { name: "Exhibits" });
  await guide.getByRole("button", { name: "The jeepney" }).click();
  await expect(guide.getByRole("status")).toContainText("Second World War");
  await guide.getByRole("button", { name: "Next" }).click();
  await expect(guide.getByRole("status")).toContainText("star lantern");
  await guide.getByRole("button", { name: "Back to the hall" }).click();
  await expect(
    guide.getByRole("button", { name: "The bahay kubo" }),
  ).toBeVisible();
  expect(errors).toEqual([]);
});

test("Ink & Needle: buy a rose gold stud and a statement hoop", async ({
  page,
}) => {
  const errors = collectErrors(page);
  await page.goto(`${STILL}&room=piercing&time=12:00&date=2026-12-23`);
  await expect(roomTitle(page)).toHaveText("Ink & Needle");
  const counter = page.getByRole("region", { name: "Piercing counter" });
  await counter.getByRole("radio", { name: "Belly button" }).click();
  await counter.getByRole("button", { name: /Rose gold stud/ }).click();
  await expect(counter.getByRole("status")).toHaveText(
    "Rose gold stud in your belly button!",
  );
  await expect(page.getByLabel(/coins$/).first()).toHaveText("75 coins");
  await expect(
    counter.getByRole("button", { name: /Rose gold stud/ }),
  ).toContainText("Wearing");
  await page.getByRole("radio", { name: "Jewelry case", exact: true }).click();
  const jewelry = page.getByRole("region", { name: "Jewelry case" });
  await jewelry.getByRole("button", { name: /Statement hoop/ }).click();
  await expect(jewelry.getByRole("status")).toHaveText("Statement hoop on.");
  await expect(page.getByLabel(/coins$/).first()).toHaveText("35 coins");
  await expect(
    jewelry.getByRole("button", { name: /Statement hoop/ }),
  ).toContainText("Wearing");
  expect(errors).toEqual([]);
});

test("Seaside Swim: rent gear, dive to the reef, spot a fish and surface with a prize", async ({
  page,
}) => {
  test.setTimeout(600_000);
  const errors = collectErrors(page);
  await page.goto(`${LOW}&room=open-water&debug=1`);
  await expect(canvasOf(page)).toHaveAttribute("data-frames", "10", {
    timeout: 240_000,
  });
  await page.getByRole("button", { name: "Rent scuba gear" }).click();
  await page.getByRole("button", { name: "Go to the Reef" }).click();
  const dive = page.getByRole("region", { name: "Reef dive" });
  await expect(dive.getByRole("meter", { name: "Air" })).toBeVisible({
    timeout: 120_000,
  });
  // swim out toward the yellow tang school ahead
  await page.keyboard.down("w");
  await expect(
    dive.getByRole("listitem", { name: "Yellow tang, spotted" }),
  ).toBeVisible({ timeout: 180_000 });
  await page.keyboard.up("w");
  // and back to the ladder, which brings her up to the surface
  await page.keyboard.down("s");
  await expect(page.getByRole("region", { name: "Dive shack" })).toBeVisible({
    timeout: 240_000,
  });
  await page.keyboard.up("s");
  await expect(page.getByRole("status", { name: "Prize" })).toContainText(
    "Reef dive",
  );
  expect(errors).toEqual([]);
});

test("the dive buoy won't take a swimmer without gear", async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto(`${LOW}&room=open-water&debug=1`);
  await expect(canvasOf(page)).toHaveAttribute("data-frames", "10", {
    timeout: 240_000,
  });
  await page.getByRole("button", { name: "Go to the Reef" }).click();
  await expect(
    page.getByRole("status").filter({ hasText: "Rent scuba gear" }),
  ).toBeVisible();
  await expect(page.getByRole("region", { name: "Dive shack" })).toBeVisible();
  expect(errors).toEqual([]);
});

test("the Galleria: buy at Glitterbox and Platform Palace, and wear them", async ({
  page,
}) => {
  // the Galleria compiles for minutes on SwiftShader, under the loading veil
  test.setTimeout(480_000);
  const errors = collectErrors(page);
  const checkoutAudio: string[] = [];
  page.on("request", (request) => {
    if (
      /\/audio\/shop-checkout\.(ogg|mp3)$/.test(new URL(request.url()).pathname)
    )
      checkoutAudio.push(request.url());
  });
  await page.goto(`${VELVET}&debug=1&time=12:00&date=2026-12-23`);
  await page.getByRole("button", { name: "Go to the Galleria" }).click();
  await expect(roomTitle(page)).toHaveText("Starlight Galleria");
  await page.getByRole("button", { name: "Shop at Glitterbox" }).click();
  const shop = page.getByRole("dialog", { name: "Glitterbox" });
  await expect(shop).toBeVisible();
  await expect(shop).toContainText("100 coins");
  // the baby tee and mini is 45 coins
  const row = shop
    .getByRole("listitem")
    .filter({ hasText: "Baby tee and mini" });
  expect(checkoutAudio).toEqual([]);
  await row.getByRole("button", { name: "Buy" }).click();
  await expect.poll(() => checkoutAudio.length).toBeGreaterThan(0);
  await expect(shop).toContainText("55 coins");
  await expect(row.getByRole("button", { name: "Wear" })).toBeVisible();
  await shop.getByRole("button", { name: "Close" }).click();
  await expect(shop).toBeHidden();
  await expect(
    page.getByRole("button", { name: "Shop at Glitterbox" }),
  ).toBeFocused();
  // Platform Palace next door: the boots are 55, all that's left
  await page.getByRole("button", { name: "Shop at Platform Palace" }).click();
  const shoes = page.getByRole("dialog", { name: "Platform Palace" });
  const boots = shoes.getByRole("listitem").filter({
    has: page.getByText("Boots", { exact: true }),
  });
  await boots.getByRole("button", { name: "Buy" }).click();
  await expect(shoes).toContainText("0 coins");
  await expect
    .poll(() =>
      page.evaluate(() => localStorage.getItem("daydaze-save-v1") ?? ""),
    )
    .toContain('"shoes":"boots"');
  await page.keyboard.press("Escape");
  await expect(shoes).toBeHidden();
  await expect(
    page.getByRole("button", { name: "Shop at Platform Palace" }),
  ).toBeFocused();
  expect(errors).toEqual([]);
});

test("the Roller Disco: put on skates, and they come off indoors", async ({
  page,
}) => {
  const errors = collectErrors(page);
  await page.goto(`${VELVET}&debug=1`);
  await page.getByRole("button", { name: "Go to the Roller Disco" }).click();
  await expect(roomTitle(page)).toHaveText("Starlite Roller Disco");
  const skates = page.getByRole("button", { name: /skates/ });
  await (await fromMenu(page, "Put on skates")).click();
  await expect(skates).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Go to Pulse" }).click();
  await expect(roomTitle(page)).toHaveText("Pulse");
  await page.getByRole("button", { name: "Menu", exact: true }).click();
  await expect(skates).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("Concrete Wave: drop in, and a run starts on the clock", async ({
  page,
}) => {
  const errors = collectErrors(page);
  await page.goto(`${LOW}&room=skatepark`);
  await expect(canvasOf(page)).toHaveAttribute("data-frames", "10");
  const panel = page.getByRole("region", { name: "Half-pipe" });
  await panel.getByRole("button", { name: "Drop in" }).click();
  await expect(panel.getByRole("button", { name: "Trick!" })).toBeVisible();
  await expect(panel.getByLabel("Score")).toContainText("0:");
  await panel.getByRole("button", { name: "Step off" }).click();
  await expect(panel.getByRole("button", { name: "Drop in" })).toBeVisible();
  expect(errors).toEqual([]);
});

// [debug button, expected room title, optional start button]
// Each debug room button lands in its room; two rooms also show their
// venue's start button once the room card is up.
for (const [button, title, extra] of [
  ["Go to Pulse", "Pulse", undefined],
  ["Go to Violet Hour", "The Violet Hour", undefined],
  ["Go to Skylark", "The Skylark", "Play Last Call at the bar"],
  ["Go to Sugar Rush", "Sugar Rush", undefined],
  ["Go to Bassline", "Bassline", "Play Bassline at the decks"],
  ["Go to Karaoke Loft", "Karaoke Loft", undefined],
  ["Go to La Noche", "La Noche", undefined],
  ["Go to Kamayan Hall", "Lechon and Kamayan Hall", undefined],
  ["Go to the Forest Trail", "Larkspur Forest Trail", undefined],
] as const) {
  test(`the debug buttons take the player to ${title}`, async ({ page }) => {
    const errors = collectErrors(page);
    await page.goto(`${VELVET}&debug=1`);
    await page.getByRole("button", { name: button }).click();
    await expect(roomTitle(page)).toHaveText(title);
    if (extra !== undefined)
      await expect(page.getByRole("button", { name: extra })).toBeVisible();
    expect(errors).toEqual([]);
  });
}

// [room, panel region, start button, what shows once the game is live]
for (const [room, region, startName, live] of [
  ["gridiron", "Field goals", "Kick field goals", "Line it up"],
  ["driving-range", "Driving range", "Get a bucket", "Backswing"],
  ["gym", "Floor routine", "Start the routine", /Now!|Go again/],
] as const) {
  test(`${room}: the game starts from its panel`, async ({ page }) => {
    const errors = collectErrors(page);
    await page.goto(`${LOW}&room=${room}`);
    await expect(canvasOf(page)).toHaveAttribute("data-frames", "10");
    const panel = page.getByRole("region", { name: region });
    await panel.getByRole("button", { name: startName }).click();
    await expect(panel.getByRole("button", { name: live })).toBeVisible();
    expect(errors).toEqual([]);
  });
}

test("Player 2's cabinet opens Gem Glam and closes back to the bar", async ({
  page,
}) => {
  const errors = collectErrors(page);
  await page.goto(`${VELVET}&debug=1`);
  await page.getByRole("button", { name: "Go to Player 2" }).click();
  await expect(roomTitle(page)).toHaveText("Player 2");
  await page
    .getByRole("button", { name: "Play Gem Glam on the cabinet" })
    .click();
  const dialog = page.getByRole("dialog", { name: "Gem Glam" });
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: "Close Gem Glam" }).click();
  await expect(dialog).toBeHidden();
  await expect(roomTitle(page)).toHaveText("Player 2");
  expect(errors).toEqual([]);
});

test("Star Siege: the fleet marches, a shot flies, and the game closes", async ({
  page,
}) => {
  const errors = collectErrors(page);
  await page.goto(`${VELVET}&debug=1`);
  await page.getByRole("button", { name: "Go to Player 2" }).click();
  await page
    .getByRole("button", { name: "Play Star Siege on the cabinet" })
    .click();
  const dialog = page.getByRole("dialog", { name: "Star Siege" });
  await dialog.getByRole("button", { name: "Play" }).click();
  await expect(dialog.getByLabel("The field")).toBeVisible();
  await expect(dialog.getByLabel("3 ships left")).toBeVisible();
  await dialog.getByRole("button", { name: "Fire" }).click();
  await dialog.getByRole("button", { name: "Close Star Siege" }).click();
  await expect(dialog).toBeHidden();
  await expect(roomTitle(page)).toHaveText("Player 2");
  expect(errors).toEqual([]);
});

test("Orbit 9: open Star Siege and walk out to Gallery Row", async ({
  page,
}) => {
  const errors = collectErrors(page);
  await page.goto(`${LOW}&room=orbit`);
  await expect(roomTitle(page)).toHaveText("Orbit 9");
  await expect(canvasOf(page)).toHaveAttribute("data-frames", "10", {
    timeout: 150_000,
  });
  await page
    .getByRole("button", { name: "Play Star Siege on the cabinet" })
    .click();
  const dialog = page.getByRole("dialog", { name: "Star Siege" });
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: "Close Star Siege" }).click();
  await expect(dialog).toBeHidden();
  await expect(roomTitle(page)).toHaveText("Orbit 9");

  // The door is behind the room's spawn, toward positive Z.
  await page.keyboard.down("KeyS");
  try {
    // The heading names the district under the player, so it reads Downtown
    // or Arts District as the walker crosses the street; any city name proves
    // the door led out of Orbit 9.
    await expect(roomTitle(page)).toHaveText(/^(Downtown|Arts District)/, {
      timeout: 120_000,
    });
  } finally {
    await page.keyboard.up("KeyS");
  }
  expect(errors).toEqual([]);
});

test("Throwback Trivia: answer a question and the right one lights up", async ({
  page,
}) => {
  const errors = collectErrors(page);
  await page.goto(`${VELVET}&debug=1`);
  await page.getByRole("button", { name: "Go to Player 2" }).click();
  await page
    .getByRole("button", { name: "Play Throwback Trivia on the cabinet" })
    .click();
  const dialog = page.getByRole("dialog", { name: "Throwback Trivia" });
  await dialog.getByRole("button", { name: "Play" }).click();
  await expect(dialog.getByText("Question 1 of 10")).toBeVisible();
  await dialog.locator(".tt-answer").first().click();
  await expect(dialog.locator('.tt-answer[data-state="right"]')).toBeVisible();
  await expect(dialog.getByText("Question 2 of 10")).toBeVisible();
  await dialog.getByRole("button", { name: "Close Throwback Trivia" }).click();
  await expect(dialog).toBeHidden();
  expect(errors).toEqual([]);
});

test("Trivia night: the host's pad opens a hosted round, and only on the night", async ({
  page,
}) => {
  const errors = collectErrors(page);
  await page.goto(`${STILL}&room=skate-diner&night=trivia-night`);
  await page
    .getByRole("button", { name: "Play Trivia Night with the host" })
    .click();
  const dialog = page.getByRole("dialog", { name: "Trivia Night" });
  await expect(dialog.getByText("Host:")).toBeVisible();
  // the week's theme, the double final and the team scoreboard
  await expect(
    dialog.getByText(/Tonight's theme: .*worth double/),
  ).toBeVisible();
  await expect(
    dialog.getByRole("region", { name: "Team scoreboard" }),
  ).toBeVisible();
  await dialog.getByRole("button", { name: "Play" }).click();
  await dialog.locator(".tt-answer").first().click();
  await expect(dialog.locator('.tt-answer[data-state="right"]')).toBeVisible();
  await expect(dialog.getByText("Host:")).toBeVisible();
  await dialog.getByRole("button", { name: "Close Trivia Night" }).click();
  await expect(dialog).toBeHidden();
  // an ordinary visit has no host and no button
  await page.goto(`${STILL}&room=skate-diner&night=pajama-party`);
  await expect(roomTitle(page)).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Play Trivia Night with the host" }),
  ).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("Game-show night: the host's pad opens Buzzer & Wheel, and only on the night", async ({
  page,
}) => {
  const errors = collectErrors(page);
  await page.goto(`${STILL}&room=hotel-rooftop&night=game-show-night`);
  await page
    .getByRole("button", { name: "Play Buzzer & Wheel with the host" })
    .click();
  const dialog = page.getByRole("dialog", { name: "Buzzer & Wheel" });
  await expect(dialog.getByText("Host:")).toBeVisible();
  await dialog.getByRole("button", { name: "Play" }).click();
  await expect(dialog.getByText("Round 1 of 8")).toBeVisible();
  // buzz on the first clue, answer, and see the right one lit
  await dialog.getByRole("button", { name: "Buzz in!" }).click();
  await dialog.locator(".gs-answer").first().click();
  await expect(dialog.locator('.gs-answer[data-state="right"]')).toBeVisible();
  await dialog.getByRole("button", { name: "Close Buzzer & Wheel" }).click();
  await expect(dialog).toBeHidden();
  // another night on the same roof has no host and no button
  await page.goto(`${STILL}&room=hotel-rooftop&night=stargazing`);
  await expect(roomTitle(page)).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Play Buzzer & Wheel with the host" }),
  ).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("Last Call opens from the Velvet Room bar and closes back to the world", async ({
  page,
}) => {
  await page.goto(VELVET);
  await page.getByRole("button", { name: "Play Last Call at the bar" }).click();
  const dialog = page.getByRole("dialog", { name: "Last Call" });
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: "Close Last Call" }).click();
  await expect(dialog).toBeHidden();
  await expect(roomTitle(page)).toHaveText("The Velvet Room");
});

test("the midway opens at the Amusement Park and a ring toss pays a grade", async ({
  page,
}) => {
  await page.goto(`${STILL}&room=amusement-park`);
  await page.getByRole("button", { name: "Play the midway games" }).click();
  const dialog = page.getByRole("dialog", { name: "The Midway" });
  await expect(dialog).toBeVisible();
  await dialog.getByRole("radio", { name: /Ring toss/ }).click();
  await dialog.getByRole("button", { name: "Play Ring toss" }).click();
  const throwRing = dialog.getByRole("button", { name: "Throw" });
  for (let i = 0; i < 10; i++) await throwRing.click();
  await expect(
    dialog.getByText(/The prize counter pays \d+ coins/),
  ).toBeVisible();
  await dialog.getByRole("button", { name: "Collect and leave" }).click();
  await expect(dialog).toBeHidden();
  await expect(roomTitle(page)).toHaveText("Amusement Park");
  // the best round goes to the prize desk, which keeps a personal best
  const prize = page.getByRole("status", { name: "Prize" });
  await expect(prize).toContainText("Ring toss");
  await expect(prize).toContainText("New personal best!");
});

test("the midway's water-gun race runs until a horse wins", async ({
  page,
}) => {
  await page.goto(`${STILL}&room=amusement-park`);
  await page.getByRole("button", { name: "Play the midway games" }).click();
  const dialog = page.getByRole("dialog", { name: "The Midway" });
  await dialog.getByRole("radio", { name: /Water-gun race/ }).click();
  await dialog.getByRole("button", { name: "Play Water-gun race" }).click();
  await expect(dialog.getByRole("list", { name: "The race" })).toBeVisible();
  await expect(dialog.getByRole("meter")).toHaveCount(4);
  // nobody squirting: a rival gets there, and the counter grades it
  await expect(
    dialog.getByText(/The prize counter pays \d+ coins/),
  ).toBeVisible({ timeout: 60_000 });
});

test("the player takes a seat at the Velvet Room bar and stands to walk", async ({
  page,
}) => {
  await page.goto(`${LOW}&room=velvet-room`);
  const canvas = canvasOf(page);
  await page.getByRole("button", { name: "Take a seat" }).click();
  await expect(canvas).toHaveAttribute("data-seated", /velvet-stool/, {
    timeout: 150_000,
  });
  await page.keyboard.down("KeyS");
  await expect(canvas).not.toHaveAttribute("data-seated", /.+/);
  await page.keyboard.up("KeyS");
});

test("the Purple Pandesal Bakery opens from a query and renders", async ({
  page,
}) => {
  const errors = collectErrors(page);
  await page.goto("/?quality=low&still=1&room=ube-bakery");
  await expect(roomTitle(page)).toHaveText("Purple Pandesal Bakery");
  await expect(page.locator("canvas")).toHaveAttribute(
    "data-frames",
    /[4-9]|10/,
  );
  expect(errors).toEqual([]);
});

test("beach volleyball at the city net: first to seven pays a prize", async ({
  page,
}) => {
  test.setTimeout(600_000);
  const errors = collectErrors(page);
  await page.goto(`${LOW}&room=city`);
  await expect(roomTitle(page)).toHaveText("Downtown", { timeout: 150_000 });
  await (await fromMenu(page, "City map")).click();
  const map = page.getByRole("dialog", { name: "City map" });
  await map.getByText("Beachside", { exact: false }).last().click();
  await map.getByRole("button", { name: "Beach volleyball" }).click();
  // the sand loads in after the jump; the net's panel waits on its first frames
  await page
    .getByRole("button", { name: "Play beach volleyball" })
    .click({ timeout: 150_000 });
  const game = page.getByRole("region", { name: "Beach volleyball" });
  // the ball flies on the court: each touch is a new flight
  const canvas = canvasOf(page);
  await expect(canvas).toHaveAttribute("data-volley-ball", /^attack-\d+$/, {
    timeout: 60_000,
  });
  const first = await canvas.getAttribute("data-volley-ball");
  await expect(canvas).not.toHaveAttribute("data-volley-ball", first ?? "", {
    timeout: 60_000,
  });
  // never touch the ball: every point drops on your side
  await expect(game.getByRole("status")).toContainText("They take it, 7 to 0", {
    timeout: 300_000,
  });
  await expect(page.getByRole("status", { name: "Prize" })).toContainText(
    "Beach volleyball",
    { timeout: 120_000 },
  );
  expect(errors).toEqual([]);
});

test("Photon Zone's target range: a pistol drill pays a prize", async ({
  page,
}) => {
  test.setTimeout(330_000);
  const errors = collectErrors(page);
  await page.goto(`${STILL}&room=laser-tag`);
  await page
    .getByRole("button", { name: "Target range" })
    .click({ timeout: 150_000 });
  await page.getByRole("button", { name: "Pistol drill" }).click();
  const panel = page.getByRole("region", { name: "Target range" });
  await page.keyboard.press("ArrowUp");
  // eighteen shots, all fired: Enter on the focused button clicks natively
  await panel.getByRole("button", { name: "Fire!" }).focus();
  for (let i = 0; i < 18; i++) await page.keyboard.press("Enter");
  await expect(panel.getByRole("status")).toContainText("Pistol drill:", {
    timeout: 60_000,
  });
  // the shots flew in the arena
  await expect(canvasOf(page)).toHaveAttribute("data-range-shots", "18");
  await expect
    .poll(async () =>
      Number((await page.locator(".coins").textContent())?.match(/\d+/)?.[0]),
    )
    .toBeGreaterThan(100);
  expect(errors).toEqual([]);
});

test("the Water Park tower: five cliff dives pay a prize", async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto(`${STILL}&room=water-park`);
  await page
    .getByRole("button", { name: "Climb the tower" })
    .click({ timeout: 150_000 });
  const panel = page.getByRole("region", { name: "Cliff dive" });
  for (let i = 0; i < 5; i++) {
    await panel.getByRole("button", { name: /Pencil drop/ }).click();
    await panel.getByRole("button", { name: "Dive!" }).click();
    await expect(panel.getByRole("status")).toContainText(
      i < 4 ? "Pick your trick." : "Set done",
      { timeout: 30_000 },
    );
  }
  // the dives happened in the world: the scene saw each entry
  await expect(canvasOf(page)).toHaveAttribute(
    "data-dive-entry",
    /^(rip|clean|splash|flop)$/,
  );
  await expect(page.getByRole("status", { name: "Prize" })).toContainText(
    "Cliff dive",
  );
  expect(errors).toEqual([]);
});

test("the Water Park speed slide: six untucked bends lose to the rival", async ({
  page,
}) => {
  const errors = collectErrors(page);
  await page.goto(`${STILL}&room=water-park`);
  await page
    .getByRole("button", { name: "Speed slide" })
    .click({ timeout: 150_000 });
  await page.getByRole("button", { name: "Race the slide" }).click();
  const panel = page.getByRole("region", { name: "Speed slide" });
  await expect(panel.getByRole("status")).toContainText("The rival takes it", {
    timeout: 60_000,
  });
  await expect(page.getByRole("status", { name: "Prize" })).toContainText(
    "Speed slide",
  );
  // the scene rode all six bends
  await expect(canvasOf(page)).toHaveAttribute("data-slide-bends", "6");
  expect(errors).toEqual([]);
});

test("pool volleyball at the Water Park pays its own prize", async ({
  page,
}) => {
  test.setTimeout(600_000);
  const errors = collectErrors(page);
  await page.goto(`${LOW}&room=water-park`);
  await page
    .getByRole("button", { name: "Pool volleyball" })
    .click({ timeout: 150_000 });
  await page.getByRole("button", { name: "Play pool volleyball" }).click();
  const game = page.getByRole("region", { name: "Pool volleyball" });
  // the rally plays across the pool: each touch is a new flight
  const canvas = canvasOf(page);
  await expect(canvas).toHaveAttribute("data-volley-ball", /^attack-\d+$/, {
    timeout: 180_000,
  });
  const first = await canvas.getAttribute("data-volley-ball");
  await expect(canvas).not.toHaveAttribute("data-volley-ball", first ?? "", {
    timeout: 120_000,
  });
  await expect(game.getByRole("status")).toContainText("They take it, 7 to 0", {
    timeout: 120_000,
  });
  await expect(page.getByRole("status", { name: "Prize" })).toContainText(
    "Pool volleyball",
    { timeout: 120_000 },
  );
  expect(errors).toEqual([]);
});

test("the Water Park water-gun battle splashes a swimmer and pays a prize", async ({
  page,
}) => {
  test.setTimeout(330_000);
  const errors = collectErrors(page);
  await page.goto("/?quality=low&prizehold=1&room=water-park");
  await page
    .getByRole("button", { name: "Water guns" })
    .click({ timeout: 150_000 });
  const canvas = canvasOf(page);
  await expect(canvas).toHaveAttribute("data-frames", "10");
  await page.getByRole("button", { name: "Grab a water gun" }).click();
  const panel = page.getByRole("region", { name: "Water-gun battle" });
  // The left swimmer is in the arc four aim steps from center.
  const left = panel.getByRole("button", { name: "◀ Left" });
  for (let i = 0; i < 4; i++) await left.click();
  const trigger = panel.getByRole("button", { name: "Squirt!" });
  // Queue a miss in the same task, before the first jet reaches the swimmer.
  await trigger.evaluate((button) => {
    if (!(button instanceof HTMLButtonElement)) return;
    button.click();
    for (let i = 0; i < 4; i++)
      window.dispatchEvent(
        new KeyboardEvent("keydown", { code: "ArrowRight" }),
      );
    window.dispatchEvent(new KeyboardEvent("keyup", { code: "ArrowRight" }));
    button.click();
  });
  await expect(canvas).toHaveAttribute("data-water-shots", "2");
  await expect(canvas).toHaveAttribute("data-water-doll-hit", "1", {
    timeout: 60_000,
  });
  // Aim with the pad, then empty the rest of the tank onto the pool.
  await panel.getByRole("button", { name: "▲ Farther" }).click();
  await page.keyboard.press("ArrowLeft");
  // Enter on the focused button clicks it natively, without waiting for the
  // panel's ticking clock to hold the layout still
  await trigger.focus();
  for (let i = 0; i < 22; i++) await page.keyboard.press("Enter");
  await expect(panel.getByRole("status")).toContainText("Battle over", {
    timeout: 60_000,
  });
  // the squirts landed on the pool in the scene
  await expect(canvas).toHaveAttribute("data-water-shots", "24");
  await expect(page.getByRole("status", { name: "Prize" })).toContainText(
    "Water-gun battle",
  );
  expect(errors).toEqual([]);
});

test("online with no server, a HUD line says the game is offline @net", async ({
  page,
}) => {
  // no Worker answers /api here, so the session gives up and plays offline
  await page.route("**/api/**", (route) => route.abort());
  await page.goto(`${STILL}&online=1`);
  await expect(page.getByRole("status", { name: "Connection" })).toContainText(
    "Playing offline",
    { timeout: 150_000 },
  );
});

test("the Karaoke Loft: a song at the mic ends in a prize", async ({
  page,
}) => {
  const errors = collectErrors(page);
  await page.goto(`${STILL}&room=karaoke`);
  // the songbook: every public-domain song is on the list; this one is short
  const book = page.getByLabel("Song");
  await expect(book.getByRole("option")).toHaveCount(SONGS.length, {
    timeout: 150_000,
  });
  await book.selectOption("happy-birthday");
  await page.getByRole("button", { name: "Sing a song" }).click();
  const panel = page.getByRole("region", { name: "Karaoke" });
  // stand silent: every note goes by, and the song still ends
  await expect(panel.getByRole("status")).toContainText("Song done", {
    timeout: 60_000,
  });
  await expect(page.getByRole("status", { name: "Prize" })).toContainText(
    "Karaoke",
  );
  expect(errors).toEqual([]);
});

test("the Karaoke Loft: notes on the beat light up the stage", async ({
  page,
}) => {
  test.setTimeout(300_000);
  const errors = collectErrors(page);
  await page.goto(`${LOW}&room=karaoke`);
  await expect(canvasOf(page)).toHaveAttribute("data-frames", "10", {
    timeout: 150_000,
  });
  await page.getByLabel("Song").selectOption("happy-birthday");
  await page.getByRole("button", { name: "Sing a song" }).click();
  // a singer in the page: sings each note's lane as it reaches the line, on
  // the session's own clock (rendering under SwiftShader is too slow to aim by)
  await page.evaluate(async () => {
    // the dev server's own copy of the module, so it's the live session
    const path = "/src/client/rooms/nightlife/karaoke/session.ts";
    type Session =
      typeof import("../src/client/rooms/nightlife/karaoke/session.ts");
    const mod: unknown = await import(/* @vite-ignore */ path);
    const isSession = (m: unknown): m is Session =>
      typeof m === "object" &&
      m !== null &&
      "karaoke" in m &&
      "nextNote" in m &&
      "songNow" in m &&
      "singOn" in m;
    if (!isSession(mod)) throw new Error("no karaoke session module");
    const s = mod;
    const id = window.setInterval(() => {
      const state = s.karaoke.get();
      if (state.phase === "off" || state.phase === "over")
        return window.clearInterval(id);
      const note = s.nextNote();
      if (state.phase === "singing" && note && s.songNow() >= note.at - 0.03)
        s.singOn(note.lane);
    }, 4);
  });
  await expect
    .poll(() => canvasOf(page).getAttribute("data-karaoke-hits"), {
      timeout: 120_000,
    })
    .toMatch(/^(?:[4-9]|1\d)$/);
  const panel = page.getByRole("region", { name: "Karaoke" });
  await expect(panel.getByRole("status")).toContainText("Song done", {
    timeout: 120_000,
  });
  await expect(page.getByRole("status", { name: "Prize" })).toContainText(
    "Karaoke",
  );
  expect(errors).toEqual([]);
});

test("Pride night at Pulse shows in the room card", async ({ page }) => {
  await page.goto(`${STILL}&room=pulse&pride=20`);
  await expect(page.getByText("It's Pride night!")).toBeVisible({
    timeout: 150_000,
  });
});

test("the haunted house: losing your nerve ends the run with a prize", async ({
  page,
}) => {
  const errors = collectErrors(page);
  await page.goto(`${STILL}&room=haunted-house`);
  // the house's first shader compile is synchronous on SwiftShader (no
  // parallel-compile extension) and blocks the page, and with it the run's
  // timers, for tens of seconds: begin only once the scene has really rendered
  await expect(canvasOf(page)).toHaveAttribute("data-frames", "10", {
    timeout: 150_000,
  });
  await page
    .getByRole("button", { name: "Step inside" })
    .click({ timeout: 150_000 });
  const panel = page.getByRole("region", { name: "Find the way out" });
  const doors = panel.getByRole("group", { name: "Doors" });
  const status = panel.getByRole("status");
  // the front hall is dressed as the run's first room
  await expect(canvasOf(page)).toHaveAttribute(
    "data-haunted-set",
    /^(parlor|nursery|library|dining|bedroom|attic|chapel|conservatory)$/,
  );
  // try doors until the run ends, one way or the other; after each pick the
  // doll walks to the door and a scare or the fade plays before the next
  const over = /You're out|nerve gives out/;
  const ready = async () =>
    over.test((await status.textContent()) ?? "")
      ? "over"
      : // a count, not isEnabled: the doors leave the page when the run ends
        (await doors.locator("button:enabled").count()) > 0
        ? "choose"
        : "busy";
  for (let i = 0; i < 30; i++) {
    await expect.poll(ready, { timeout: 30_000 }).not.toBe("busy");
    if ((await ready()) === "over") break;
    await doors
      .getByRole("button")
      .nth(i % 3)
      .click();
  }
  await expect(status).toContainText(/You're out|nerve gives out/);
  await expect(page.getByRole("status", { name: "Prize" })).toContainText(
    "Haunted house",
  );
  expect(errors).toEqual([]);
});

test("event nights with a signature look render clean: lasers, blacklight, indigo sky", async ({
  page,
}) => {
  test.setTimeout(330_000);
  const errors = collectErrors(page);
  // [club-night id (`?night=`), a room that hosts it]
  for (const [night, room] of [
    ["mall-rave", "galleria"],
    ["uv-night", "mini-golf"],
    ["stargazing", "hotel-rooftop"],
  ]) {
    await page.goto(`${LOW}&room=${room}&night=${night}&time=23:30`);
    await expect(page.locator("canvas")).toHaveAttribute("data-frames", "10", {
      timeout: 150_000,
    });
    await expect(page.locator(".venue-event[data-night]")).toHaveCount(1);
  }
  expect(errors).toEqual([]);
});

test("museum donations preserve the city find and pay once", async ({
  page,
}) => {
  test.setTimeout(240_000);
  await seedSave(page, { finds: ["downtown-1"] });
  await page.goto(`${STILL}&room=museum`, { timeout: 150_000 });
  await expect(roomTitle(page)).toHaveText("Museo ng Little Manila", {
    timeout: 150_000,
  });
  await page
    .getByRole("group", { name: "Games here" })
    .getByRole("button", { name: "Donations" })
    .click();
  const panel = page.getByRole("region", { name: "Museum donations" });
  const donate = panel.getByRole("button", {
    name: "Donate Downtown Sunburst pin",
  });
  await donate.click();
  await expect(
    panel.getByRole("list", { name: "Donated discoveries" }),
  ).toContainText("Downtown Sunburst pin");
  await expect(donate).toHaveCount(0);
  await expect
    .poll(() => readSave(page).then((save) => save.donations))
    .toEqual(["city:downtown-1"]);
  expect((await readSave(page)).finds).toEqual(["downtown-1"]);
  await page.reload();
  await page
    .getByRole("group", { name: "Games here" })
    .getByRole("button", { name: "Donations" })
    .click();
  await expect(
    panel.getByRole("list", { name: "Donated discoveries" }),
  ).toContainText("Downtown Sunburst pin");
});

test("museum field trail records ordered clues and retains its exhibit", async ({
  page,
}) => {
  await page.goto("/?quality=low&still=1&room=museum");
  await page.getByRole("button", { name: "Start Made by hand" }).click();
  await expect(
    page.getByRole("button", { name: "Collect field note" }),
  ).toBeDisabled();
  for (const room of ["pottery", "gallery", "thrift-temple", "museum"]) {
    await page.goto(`/?quality=low&still=1&room=${room}`);
    await page.getByRole("button", { name: "Collect field note" }).click();
  }
  await expect(
    page.getByText("Clay, color and second chances · Exhibit complete"),
  ).toBeVisible();
  await page.reload();
  await expect(
    page.getByText("Clay, color and second chances · Exhibit complete"),
  ).toBeVisible();
});
