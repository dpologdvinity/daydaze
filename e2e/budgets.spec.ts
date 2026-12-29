// Playwright end-to-end tests for low-tier draw call budgets (AGENTS.md: under
// 250 draw calls on the low tier). Each test opens a room at `?quality=low
// &still=1` and reads the canvas's `data-calls` once `data-frames` reaches 10.
// Ten frames only prove the canvas rendered; streamed-in assets may still be
// mounting, so a new budget test must also wait for its room's own markers. Waits are on those
// canvas attributes (never waitForTimeout), with generous timeouts because
// shaders compile on the CPU SwiftShader renderer. Covers every room in the
// list below, Pulse (plus its Bassline minigame), and a furnished apartment.
import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import {
  STILL,
  skipOnboarding,
  seedSave,
  roomTitle,
  canvasOf,
} from "./client-helpers.ts";
import { recordTestMap } from "./test-map.ts";

// on main, record which files each test loads (e2e/test-map.ts, read by
// scripts/select-tests.ts), and cap retry timeouts
recordTestMap(test);

test.beforeEach(async ({ page }) => {
  await skipOnboarding(page);
});

test.describe("room low-tier draw call budgets", () => {
  // Reuse one browser context and page per worker so read-only room checks do
  // not pay cold Chromium/WebGL startup for every room. mode "default" keeps
  // failures isolated (Playwright restarts the worker on failure).
  test.describe.configure({ mode: "default" });
  let budgetContext: BrowserContext | undefined;
  let budgetPage: Page | undefined;

  test.afterAll(async () => {
    await budgetContext?.close();
    budgetContext = undefined;
    budgetPage = undefined;
  });

  // Rooms checked one by one; add a new room here when it ships. The names
  // are `RoomId`s from src/game/rooms.ts (the `?room=` URL flag).
  for (const room of [
    "rooftop-bar",
    "sugar-rush",
    "warehouse",
    "karaoke",
    "bowling",
    "arcade-bar",
    "orbit",
    "la-noche",
    "mini-golf",
    "dome",
    "stadium",
    "kamayan-hall",
    "galleria",
    "roller-rink",
    "skatepark",
    "gridiron",
    "driving-range",
    "gym",
    "violet-hour",
    "boba-matcha",
    "marina",
    "courtside",
    "catwalk",
    "mermaid-cove",
    "amusement-park",
    "ice-rink",
    "aquarium",
    "skate-diner",
    "museum",
    "halo-halo-cafe",
    "ramen-shop",
    "sushi-bar",
    "lune",
    "bistro",
    "salon",
    "piercing",
    "laser-tag",
    "market",
    "paintball",
    "music-studio",
    "zoo",
    "dealership",
    "jazz-club",
    "vinyl-vault",
    "back-room",
    "video-store",
    "tiki-bar",
    "thrift-temple",
    "espresso-lab",
    "hotel-rooftop",
    "bookshop",
    "patisserie",
    "florist",
    "gallery",
    "surf-shack",
    "boardwalk-arcade",
    "drive-in",
    "wine-bar",
    "open-water",
    "reef-dive",
    "farm",
    "forest",
    "garden",
  ] as const) {
    test(`${room} renders within the low-tier draw call budget`, async ({
      browser,
      viewport,
    }) => {
      // Initialize lazily inside the test body so recordTestMap's beforeEach
      // has already patched browser.newContext() to watch requests.
      if (!budgetContext || !budgetPage || budgetPage.isClosed()) {
        // browser.newContext() does not apply the project's `use` options, so
        // pass the configured viewport explicitly.
        budgetContext = await browser.newContext({ viewport });
        await skipOnboarding(budgetContext);
        budgetPage = await budgetContext.newPage();
      }
      const page = budgetPage;
      await page.goto(`${STILL}&room=${room}`);
      const canvas = canvasOf(page);
      // the doll alone draws under 10 calls: wait for the room's own frame
      // (more than 15 calls), which takes a while to compile on the CPU
      // renderer
      await expect
        .poll(async () => Number(await canvas.getAttribute("data-calls")), {
          timeout: 120_000,
        })
        .toBeGreaterThan(15);
      // the first frames draw mid-load (streamed dolls can show both LOD
      // meshes for a frame), so read the count once the tenth frame settled it
      await expect(canvas).toHaveAttribute("data-frames", "10", {
        timeout: 120_000,
      });
      expect(page.viewportSize()).toEqual(viewport);
      await expect(
        page.getByRole("dialog", { name: "Welcome to Daydaze" }),
      ).toHaveCount(0);
      expect(Number(await canvas.getAttribute("data-calls"))).toBeLessThan(250);
    });
  }
});

test("Pulse renders within the low-tier draw call budget and Bassline opens/closes", async ({
  page,
}) => {
  test.setTimeout(300_000);
  await page.goto(`${STILL}&room=pulse`);
  const canvas = canvasOf(page);
  // Pulse loads lazily, and the frame counter stops after ten frames, so wait
  // for the club's frame: the player's 3D doll alone draws under 10 calls.
  await expect
    .poll(async () => Number(await canvas.getAttribute("data-calls")), {
      timeout: 240_000,
    })
    .toBeGreaterThan(40);
  // the first frames draw mid-load, so read the count once frame ten settled it
  await expect(canvas).toHaveAttribute("data-frames", "10", {
    timeout: 120_000,
  });
  expect(Number(await canvas.getAttribute("data-calls"))).toBeLessThan(250);
  await page
    .getByRole("button", { name: "Play Bassline at the DJ booth" })
    .click();
  const dialog = page.getByRole("dialog", { name: "Bassline" });
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: "Close Bassline" }).click();
  await expect(dialog).toBeHidden();
  await expect(roomTitle(page)).toHaveText("Pulse");
});

// 48 pieces from three furniture kinds (16 each, two variants) exercise
// instancing: draw calls must grow with kinds, not with piece count.
test("apartment: a fully furnished flat with repeated pieces stays within the low-tier draw call budget", async ({
  page,
}) => {
  const furniture = Array.from({ length: 48 }, (_, i) => ({
    id: i < 16 ? "lamp" : i < 32 ? "plant" : "armchair",
    cell: [i % 8, Math.floor(i / 8)],
    rotation: i % 4,
    variant: i < 32 ? 0 : 1,
  }));
  await seedSave(page, {
    home: { locked: true, guests: "use", furniture },
  });
  await page.goto(`${STILL}&room=apartment`);
  const canvas = canvasOf(page);
  await expect(canvas).toHaveAttribute("data-frames", "10", {
    timeout: 120_000,
  });
  const calls = Number(await canvas.getAttribute("data-calls"));
  expect(calls).toBeGreaterThan(10);
  expect(calls).toBeLessThan(250);
});
