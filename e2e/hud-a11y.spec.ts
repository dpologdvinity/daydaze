// Playwright end-to-end tests for the HUD and its panels: the Graphics and
// Credits sheets, photos and the photo booth, the sky journal, chat, axe
// accessibility scans, the first-visit walkthrough, collections, the daily
// streak and milestone card (focus management), a chunk that fails to load,
// NPC memory, and the "panel kit" layout checks (tall stations scrolling,
// phone-width docking, tap-target sizes, nothing past the viewport edge).
// Client suite spec (e2e/config/playwright.config.ts).
//
// Waits are on the canvas's `data-*` attributes (`data-frames` reaching 10,
// `data-shown`, `data-buzz`, `data-apartment-photos`, ...) and on role
// locators and `expect` auto-retry, never waitForTimeout. Viewport changes
// (`page.setViewportSize`) stand in for device sizes: the config default is
// 1280x800. Layout assertions read bounding boxes; the screenshots written
// to `test-results/` are for a human to look at and are not compared.
// Tests tagged `@net` (in their title) belong to the smoke set that
// scripts/select-tests.ts prefers for broad networking changes.
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Locator } from "@playwright/test";
import {
  aimFor,
  CELESTIAL_TARGETS,
  type CelestialTarget,
} from "../src/game/hobbies/celestial.ts";
import { piercerBank } from "../src/game/dialogue/piercer.ts";
import { fillPlaceholders } from "../src/game/dialogue/pick.ts";
import { DEFAULT_LOOK } from "../src/game/avatar/look.ts";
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
  milestoneOverCalendar,
  openPanelRoom,
} from "./client-helpers.ts";
import { recordTestMap } from "./test-map.ts";

// on main, record which files each test loads (e2e/test-map.ts), and cap retry timeouts
recordTestMap(test);

test.beforeEach(async ({ page }) => {
  await skipOnboarding(page);
});

test("city event popup hides while full-screen panels are open", async ({
  page,
}) => {
  // a cold city load plus three panels is over the default 180 s on a busy CPU
  test.setTimeout(330_000);
  await page.goto(`${STILL}&room=city&heist=6.5&at=-170,9`);
  // the city's first shader compile is synchronous on SwiftShader (no
  // parallel-compile extension) and freezes the page, so a panel opened
  // meanwhile (the lazy city map) renders only when it ends: wait for it
  await expect(canvasOf(page)).toHaveAttribute("data-frames", "10", {
    timeout: 150_000,
  });
  // The popup is plain text, not a dialog: it must disappear behind each
  // full-screen panel (dressing room, city map, Plate Rush) and return on close.
  // Check visual visibility even when a native modal hides the HUD from the
  // accessibility tree. Its backdrop is translucent.
  const popup = page.getByText("Heist at City Trust", { exact: true });
  await expect(popup).toBeVisible();
  await page
    .getByRole("button", { name: "Dressing room", exact: true })
    .click();
  await expect(
    page.getByRole("region", { name: "Get the look" }),
  ).toBeVisible();
  await expect(popup).toBeHidden({ timeout: 5_000 });
  await page.getByRole("button", { name: "Close dressing room" }).click();
  await expect(popup).toBeVisible();

  await (await fromMenu(page, "City map")).click();
  const map = page.getByRole("dialog", { name: "City map" });
  await expect(map).toBeVisible();
  await expect(popup).toBeHidden({ timeout: 5_000 });
  await map.getByRole("button", { name: "Close", exact: true }).click();
  await expect(popup).toBeVisible();

  await (await fromMenu(page, "Plate Rush")).click();
  const phone = page.getByRole("dialog", { name: "Plate Rush" });
  await expect(phone).toBeVisible();
  await expect(popup).toBeHidden({ timeout: 5_000 });
  await phone.getByRole("button", { name: "Close Plate Rush" }).click();
  await expect(popup).toBeVisible();
});

// The Graphics sheet: pick a preset, flip a switch (the preset becomes Custom),
// and the choice is saved. It starts on Performance so the run stays light.
test("Graphics opens from Menu, flips to Custom and saves the choice", async ({
  page,
}) => {
  const errors = collectErrors(page);
  await page.addInitScript(
    ([key, graphics]) =>
      localStorage.setItem(
        key,
        JSON.stringify({ version: 1, onboarded: true, settings: { graphics } }),
      ),
    [SAVE, { preset: "performance" }] as const,
  );
  await page.goto("/?still=1&prizehold=1&room=velvet-room");
  const menuButton = page.getByRole("button", { name: "Menu", exact: true });
  await (await fromMenu(page, "Graphics")).click();
  const panel = page.getByRole("dialog", { name: "Graphics", exact: true });
  await expect(
    panel.getByRole("button", { name: "Close graphics" }),
  ).toBeFocused();
  const presets = panel.getByRole("radiogroup", { name: "Graphics preset" });
  await expect(
    presets.getByRole("radio", { name: "Performance" }),
  ).toBeChecked();
  await expect(presets.getByRole("radio", { name: "Custom" })).toHaveCount(0);
  await expect(
    panel.getByRole("checkbox", { name: "High-quality models" }),
  ).not.toBeChecked();
  await panel.getByRole("checkbox", { name: "High-quality models" }).check();
  await expect(presets.getByRole("radio", { name: "Custom" })).toBeChecked();
  await expect(page.locator("canvas").first()).toHaveAttribute(
    "data-model-detail",
    "high",
  );
  await panel.getByRole("checkbox", { name: "Shadows" }).check();
  await expect
    .poll(async () => (await readSave(page)).settings?.graphics)
    .toMatchObject({
      preset: "custom",
      tier: "low",
      highDetail: true,
      shadows: true,
    });
  await page.keyboard.press("Escape");
  await expect(panel).toHaveCount(0);
  await expect(menuButton).toBeFocused();
  expect(errors).toEqual([]);
});

// Credits must remain readable and keyboard-accessible from the menu.
test("Credits opens from Menu and restores focus when closed", async ({
  page,
}) => {
  await page.goto(`${VELVET}`);
  const menuButton = page.getByRole("button", { name: "Menu", exact: true });
  await (await fromMenu(page, "Credits")).click();
  const panel = page.getByRole("dialog", { name: "Credits", exact: true });
  const close = panel.getByRole("button", { name: "Close credits" });
  await expect(panel).toBeVisible();
  await expect(close).toBeFocused();
  await expect(
    page.getByRole("dialog", { name: "Menu", exact: true }),
  ).toHaveCount(0);
  await expect(
    panel.getByText("Procedural music and generated sound effects", {
      exact: true,
    }),
  ).toBeVisible();
  await expect(
    panel.getByText("Mixamo animations (Adobe), used under Mixamo's terms"),
  ).toBeVisible();
  const entry = panel.getByRole("link", { name: "three.js", exact: true });
  await entry.scrollIntoViewIfNeeded();
  await expect(entry).toBeVisible();
  await expect(entry).toHaveAttribute(
    "href",
    "https://github.com/mrdoob/three.js",
  );
  await expect(entry).toHaveAttribute("target", "_blank");
  await expect(entry).toHaveAttribute("rel", "noopener noreferrer");
  await page.keyboard.press("Escape");
  await expect(panel).toHaveCount(0);
  await expect(menuButton).toBeFocused();
  // Check the Close path and a small phone layout in the same short journey.
  await page.setViewportSize({ width: 390, height: 844 });
  await (await fromMenu(page, "Credits")).click();
  await expect(close).toBeInViewport();
  await entry.scrollIntoViewIfNeeded();
  await expect(entry).toBeInViewport();
  await expect(close).toBeInViewport();
  await close.click();
  await expect(panel).toHaveCount(0);
  await expect(menuButton).toBeFocused();
});

test("Take a photo saves a framed snapshot named for the place", async ({
  page,
}) => {
  test.setTimeout(330_000);
  const errors = collectErrors(page);
  await page.goto(`${LOW}&room=tiki-bar`);
  await expect(canvasOf(page)).toHaveAttribute("data-frames", "10", {
    timeout: 150_000,
  });
  const saved = page.waitForEvent("download");
  await (await fromMenu(page, "Take a photo")).click();
  expect((await saved).suggestedFilename()).toMatch(
    /^daydaze-the-coconut-grove-\d{4}-\d{2}-\d{2}-\d{4}\.png$/,
  );
  expect(errors).toEqual([]);
});

test("photography assignments and apartment framing survive reload", async ({
  page,
}) => {
  test.setTimeout(420_000);
  await page.goto(`${STILL}&room=apartment`);
  const picture = page.waitForEvent("download");
  await (await fromMenu(page, "Take a photo")).click();
  await picture;
  await (await fromMenu(page, "Collections")).click();
  const collections = page.getByRole("dialog", { name: "Collections" });
  const assignment = collections
    .getByRole("listitem")
    .filter({ hasText: "Home in the City" });
  await expect(assignment).toContainText("Completed");
  const frame = collections.getByRole("button", {
    name: /^Frame snapshot at /,
  });
  await frame.click();
  await expect(frame).toHaveAttribute("aria-pressed", "true");

  await page.reload();
  await (await fromMenu(page, "Collections")).click();
  await expect(assignment).toContainText("Completed");
  await expect(frame).toHaveAttribute("aria-pressed", "true");
});

/** Use the same keyboard/touch sliders shown at the eyepiece. The fixed city
 * preview date keeps the guide's rotating coordinates reproducible. */
async function aimAtSky(journal: Locator, id: CelestialTarget, hour: number) {
  const target = CELESTIAL_TARGETS.find((object) => object.id === id);
  if (!target) throw new Error("Unknown telescope target");
  await journal
    .getByRole("button", { name: new RegExp(`^${target.title}`) })
    .click();
  const aim = aimFor(id, {
    hour,
    rain: 0,
    day: 3,
    month: 7,
    cycle: Math.floor(Date.UTC(2027, 6, 3) / 86_400_000),
  });
  await journal
    .getByRole("slider", { name: /Azimuth/ })
    .fill(String(aim.azimuth));
  await journal
    .getByRole("slider", { name: /Elevation/ })
    .fill(String(aim.elevation));
  await expect(journal.getByRole("status")).toHaveText("Focused");
}

test("rooftop stargazing records a clear-night sighting in the sky journal", async ({
  page,
}) => {
  test.setTimeout(420_000);
  await page.goto(
    `${STILL}&room=hotel-rooftop&at=-3.2,5.2&time=23:00&date=2027-07-03&weather=clear`,
  );
  await page
    .getByRole("button", { name: "Use telescope" })
    .click({ timeout: 150_000 });
  const journal = page.getByRole("dialog", { name: "Sky journal" });
  await aimAtSky(journal, "orion", 23);
  await journal.getByRole("button", { name: "Observe Orion" }).click();
  await expect(journal).toContainText("Orion recorded in your sky journal.");
  await expect(journal).toContainText("1/8");
  await expect
    .poll(() => readSave(page).then((save) => save.celestial?.observed))
    .toContain("orion");
  await page.reload();
  await page
    .getByRole("button", { name: "Use telescope" })
    .click({ timeout: 150_000 });
  await expect(journal).toContainText("1/8");
  await expect(
    journal.getByRole("button", { name: "Observe Orion" }),
  ).toBeDisabled();
});

test("rooftop telescope focuses, photographs three objects and completes the constellation set", async ({
  page,
}) => {
  test.setTimeout(480_000);
  const rooftop = `${STILL}&room=hotel-rooftop&at=-3.2,5.2&date=2027-07-03&weather=clear`;
  const journal = page.getByRole("dialog", { name: "Sky journal" });
  await page.goto(`${rooftop}&time=23:00`);
  await page
    .getByRole("button", { name: "Use telescope" })
    .click({ timeout: 150_000 });
  await journal.getByRole("slider", { name: /Azimuth/ }).fill("0");
  await expect(
    journal.getByRole("button", { name: "Photograph Orion" }),
  ).toBeDisabled();
  for (const id of ["orion", "cassiopeia", "taurus"] as const) {
    await aimAtSky(journal, id, 23);
    const target = CELESTIAL_TARGETS.find((object) => object.id === id);
    if (!target) throw new Error("Unknown telescope target");
    const downloaded = page.waitForEvent("download");
    await journal
      .getByRole("button", { name: `Photograph ${target.title}` })
      .click();
    expect((await downloaded).suggestedFilename()).toMatch(/\.png$/);
    await expect
      .poll(() => readSave(page).then((save) => save.celestial?.photos))
      .toContain(id);
  }
  await aimAtSky(journal, "ursa", 23);
  await journal.getByRole("button", { name: "Observe Ursa Major" }).click();
  await expect
    .poll(() => readSave(page).then((save) => save.celestial?.observed))
    .toContain("ursa");
  await aimAtSky(journal, "venus", 23);
  await journal.getByRole("button", { name: "Observe Venus" }).click();
  await expect
    .poll(() => readSave(page).then((save) => save.celestial?.observed))
    .toContain("venus");
  await page.goto(`${rooftop}&time=01:00`);
  await page
    .getByRole("button", { name: "Use telescope" })
    .click({ timeout: 150_000 });
  await aimAtSky(journal, "lyra", 1);
  await journal.getByRole("button", { name: "Observe Lyra" }).click();
  await aimAtSky(journal, "cygnus", 1);
  await journal.getByRole("button", { name: "Observe Cygnus" }).click();
  await expect(journal).toContainText("Your constellation chart is ready");
  await expect
    .poll(() => readSave(page).then((save) => save.progression?.hobbies))
    .toEqual(
      expect.arrayContaining(["celestial:photos", "celestial:constellations"]),
    );
  await expect
    .poll(() =>
      page.evaluate(() => localStorage.getItem("daydaze-album-v1") ?? ""),
    )
    .toContain("Telescope - Orion");
  await page.reload();
  await page
    .getByRole("button", { name: "Use telescope" })
    .click({ timeout: 150_000 });
  await expect(journal).toContainText("Your constellation chart is ready");
  await expect(journal).toContainText("Photos 3/3");
});

test("the photo booth saves a solo polaroid to the apartment gallery", async ({
  page,
}) => {
  test.setTimeout(480_000);
  await page.setViewportSize({ width: 900, height: 600 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  const errors = collectErrors(page);
  const info = test.info();
  await page.goto(`${STILL}&room=amusement-park&at=-7.9,-7.4`);
  await expect(canvasOf(page)).toHaveAttribute("data-frames", "10", {
    timeout: 240_000,
  });
  await page
    .getByRole("button", { name: "Visit photo booth", exact: true })
    .click();
  const dialog = page.getByRole("dialog", { name: "Photo booth" });
  await dialog.getByRole("button", { name: "Take a solo photo" }).click();
  await dialog.getByRole("button", { name: "Close photo booth" }).click();
  await expect(dialog).toBeHidden();
  expect(
    await page.evaluate(() => localStorage.getItem("daydaze-album-v1") ?? "[]"),
  ).toBe("[]");
  await page
    .getByRole("button", { name: "Visit photo booth", exact: true })
    .click();
  await dialog.getByRole("button", { name: "Take a solo photo" }).click();
  await dialog.getByRole("checkbox", { name: "High-quality portrait" }).check();
  await expect
    .poll(
      () =>
        dialog
          .locator("canvas")
          .evaluate(
            (canvas) =>
              canvas instanceof HTMLCanvasElement &&
              canvas.clientWidth > 0 &&
              canvas.width >= canvas.clientWidth * 1.9,
          ),
      { timeout: 30_000 },
    )
    .toBe(true);
  await dialog
    .getByRole("button", { name: "Ready for photo" })
    .click({ timeout: 120_000 });
  await expect(
    dialog.getByRole("img", { name: "Your instant print" }),
  ).toBeVisible({ timeout: 60_000 });
  await expect(
    dialog.getByRole("img", { name: "Your instant print" }),
  ).toHaveCSS("animation-name", "none");
  await info.attach("booth-polaroid", {
    body: await page.screenshot(),
    contentType: "image/png",
  });
  const saved = page.waitForEvent("download");
  await dialog.getByRole("button", { name: "Download photo" }).click();
  expect((await saved).suggestedFilename()).toMatch(
    /^daydaze-amusement-park-photo-booth-/,
  );
  await dialog.getByRole("button", { name: "Done" }).click();
  await page.goto(`${STILL}&room=apartment`);
  await expect(canvasOf(page)).toHaveAttribute("data-apartment-photos", "1", {
    timeout: 240_000,
  });
  await info.attach("apartment-photo-gallery", {
    body: await page.screenshot(),
    contentType: "image/png",
  });
  await page
    .getByRole("button", { name: "Photo album", exact: true })
    .dispatchEvent("click");
  await expect(
    page.getByRole("img", { name: "A snapshot at Amusement Park Photo Booth" }),
  ).toBeVisible();
  expect(errors).toEqual([]);
});

test("the photo booth supports a wheelchair portrait", async ({ page }) => {
  test.setTimeout(480_000);
  await page.setViewportSize({ width: 900, height: 600 });
  await seedSave(page, { look: { ...DEFAULT_LOOK, gait: "wheelchair" } });
  const errors = collectErrors(page);
  await page.goto(`${STILL}&room=amusement-park&at=-7.9,-7.4`);
  await expect(canvasOf(page)).toHaveAttribute("data-frames", "10", {
    timeout: 240_000,
  });
  await page
    .getByRole("button", { name: "Visit photo booth", exact: true })
    .click();
  const dialog = page.getByRole("dialog", { name: "Photo booth" });
  await dialog.getByRole("button", { name: "Take a solo photo" }).click();
  await expect(dialog.getByText("Seated portrait")).toBeVisible();
  await dialog
    .getByRole("button", { name: "Ready for photo" })
    .click({ timeout: 120_000 });
  await expect(
    dialog.getByRole("img", { name: "Your instant print" }),
  ).toBeVisible({ timeout: 60_000 });
  expect(errors).toEqual([]);
});

test("a few drinks in, chat stretches its vowels @net", async ({ page }) => {
  test.setTimeout(330_000);
  await page.goto(`${LOW}&room=back-room&adult=1&debug=1`);
  await expect(canvasOf(page)).toHaveAttribute("data-frames", "10", {
    timeout: 150_000,
  });
  await expect(page.locator(".tag")).toHaveAttribute("data-shown", "true", {
    timeout: 150_000,
  });
  const drink = page.getByRole("button", { name: "Have a drink" });
  await drink.click({ timeout: 150_000 });
  for (let i = 0; i < 4; i++) await drink.click();
  // two minutes on, five cocktails have absorbed: past 0.10, where slurring starts
  const later = page.getByRole("button", { name: "Debug: a minute later" });
  for (let i = 0; i < 2; i++) await later.click();
  await expect
    .poll(async () => Number(await canvasOf(page).getAttribute("data-buzz")))
    .toBeGreaterThan(0.5);
  const line = "a e i o u a e i o u a e i o u a e i o u a e i o u";
  const input = page.getByRole("textbox", { name: "Chat message" });
  await input.fill(line);
  await input.press("Enter");
  await expect(input).toHaveValue("");
  // the same letters in the same order, some of them doubled up
  const said = page.getByRole("status").filter({ hasText: /^a+ e+ i+ o+ u+/ });
  await expect(said).toHaveText(/([aeiou])\1/);
});

test("chat shows what you said above your doll @net", async ({ page }) => {
  await page.goto(VELVET);
  await expect(canvasOf(page)).toHaveAttribute("data-frames", "10", {
    timeout: 150_000,
  });
  await expect(page.locator(".tag")).toHaveAttribute("data-shown", "true", {
    timeout: 150_000,
  });
  const input = page.getByRole("textbox", { name: "Chat message" });
  await input.fill("velvet hour anyone?");
  await input.press("Enter");
  await expect(input).toHaveValue("");
  // the HUD's food toast is a status too (an empty live region): pick by text
  await expect(
    page.getByRole("status").filter({ hasText: "velvet hour anyone?" }),
  ).toBeVisible();
});

test("the overlay passes an axe scan", async ({ page }) => {
  await page.goto(`${VELVET}&debug=1`);
  await expect(roomTitle(page)).toBeVisible();
  const results = await new AxeBuilder({ page }).exclude("canvas").analyze();
  expect(results.violations).toEqual([]);
});

test("the newer game panels pass an axe scan once started", async ({
  page,
}) => {
  test.setTimeout(600_000);
  // [room, the button that starts that room's game]
  const panels: [string, string][] = [
    ["water-park", "Climb the tower"],
    ["karaoke", "Sing a song"],
    ["haunted-house", "Step inside"],
    ["kamayan-hall", "Cook against Tita Baby"],
    ["back-room", "Deal in with Odette"],
  ];
  for (const [room, start] of panels) {
    await page.goto(`${STILL}&room=${room}&time=12:00&date=2026-12-23`);
    await page.getByRole("button", { name: start }).click({ timeout: 150_000 });
    const results = await new AxeBuilder({ page }).exclude("canvas").analyze();
    expect(results.violations, room).toEqual([]);
  }
});

test("a new player gets the walkthrough, and a skip keeps it away", async ({
  browser,
}) => {
  test.setTimeout(330_000);
  // a context of its own: no beforeEach seed, a truly fresh save, so the
  // first-visit walkthrough opens
  const context = await browser.newContext({
    viewport: { width: 1280, height: 800 },
  });
  const page = await context.newPage();
  await page.goto(VELVET);
  const welcome = page.getByRole("dialog", { name: "Welcome to Daydaze" });
  await expect(welcome).toBeVisible({ timeout: 150_000 });
  await welcome.getByRole("button", { name: "Skip" }).click();
  await expect(welcome).toHaveCount(0);
  await page.reload();
  await expect(roomTitle(page)).toBeVisible({ timeout: 150_000 });
  await expect(
    page.getByRole("button", { name: "Dressing room" }),
  ).toBeVisible();
  await expect(welcome).toHaveCount(0);
  await context.close();
});

// 640x360 is a phone held sideways: both buttons must be fully inside it.
test("the walkthrough keeps Skip and Next on screen on a short landscape phone", async ({
  browser,
}) => {
  test.setTimeout(330_000);
  const context = await browser.newContext({
    viewport: { width: 640, height: 360 },
    hasTouch: true,
    isMobile: true,
  });
  const page = await context.newPage();
  await page.goto(VELVET);
  const welcome = page.getByRole("dialog", { name: "Welcome to Daydaze" });
  await expect(welcome).toBeVisible({ timeout: 150_000 });
  for (const name of ["Skip", "Next"]) {
    const box = await welcome.getByRole("button", { name }).boundingBox();
    expect(box, `${name} is laid out`).not.toBeNull();
    if (box) {
      expect(box.x, `${name} past the left edge`).toBeGreaterThanOrEqual(0);
      expect(
        box.x + box.width,
        `${name} past the right edge`,
      ).toBeLessThanOrEqual(640);
      expect(box.y, `${name} below the top edge`).toBeGreaterThanOrEqual(0);
      expect(
        box.y + box.height,
        `${name} above the bottom edge`,
      ).toBeLessThanOrEqual(360);
    }
  }
  await context.close();
});

test("the walkthrough names you, dresses you and shows you around", async ({
  browser,
}) => {
  test.setTimeout(330_000);
  const context = await browser.newContext({
    viewport: { width: 1280, height: 800 },
  });
  const page = await context.newPage();
  await page.goto(VELVET);
  const welcome = page.getByRole("dialog", { name: "Welcome to Daydaze" });
  await welcome
    .getByRole("textbox", { name: "Your name" })
    .fill("Velvet Kat", { timeout: 150_000 });
  // Axe-scans just the walkthrough card, at the current step.
  const scan = async () =>
    expect(
      (await new AxeBuilder({ page }).include(".onboarding").analyze())
        .violations,
    ).toEqual([]);
  await scan();
  await welcome.getByRole("button", { name: "Next" }).click();
  await welcome.getByRole("radio", { name: "Off duty" }).click();
  await scan();
  await expect(canvasOf(page)).toHaveAttribute("data-wearing", /outfit/);
  await welcome.getByRole("button", { name: "Next" }).click();
  await expect(welcome).toContainText("Start your night");
  await scan();
  await welcome.getByRole("button", { name: "Just explore" }).click();
  await expect(welcome).toHaveCount(0);
  await expect(page.locator(".nametag").first()).toHaveText(
    /^Velvet Kat · Lv \d+/,
  );
  const saved = await readSave(page);
  expect(saved).toMatchObject({
    name: "Velvet Kat",
    onboarded: true,
    look: { outfit: "jeans", hairStyle: "coils" },
  });
  // exploring instead of picking a night out leaves no plan card behind
  expect(saved.firstNight).toBeUndefined();
  await expect(
    page.getByRole("region", { name: "Tonight's plan" }),
  ).toHaveCount(0);
  await context.close();
});

test("a first night out: pick Fame, the plan card shows, travels and is saved", async ({
  browser,
}) => {
  test.setTimeout(330_000);
  const context = await browser.newContext({
    viewport: { width: 1280, height: 800 },
  });
  const page = await context.newPage();
  await page.goto(`${STILL}&room=city`);
  const welcome = page.getByRole("dialog", { name: "Welcome to Daydaze" });
  await expect(welcome).toBeVisible({ timeout: 150_000 });
  await welcome.getByRole("button", { name: "Next" }).click();
  await welcome.getByRole("button", { name: "Next" }).click();
  await welcome.getByRole("button", { name: /Fame: Karaoke Loft/ }).click();
  await expect(welcome).toHaveCount(0);
  const plan = page.getByRole("region", { name: "Tonight's plan" });
  await expect(plan).toContainText("Karaoke Loft");
  // the map's own travel lands on the sidewalk outside the door; walking in
  // (or the door the guide points at) is the normal route from there
  await plan.getByRole("button", { name: "Take me there" }).click();
  await expect(page.locator("canvas")).toHaveAttribute("data-frames", "10", {
    timeout: 150_000,
  });
  // the plan is in the save, so a reload or another room keeps it
  const saved = await readSave(page);
  expect(saved.firstNight).toEqual({ path: "fame", done: false });
  await context.close();
});

test("collections: the album counts places, a full set pays, stickers show grades", async ({
  page,
}) => {
  test.setTimeout(330_000);
  await seedSave(page, {
    coins: 100,
    wardrobe: [
      "tracksuit-y2k",
      "baby-tee-mini",
      "platforms",
      "lips-blue-raspberry-gloss",
      "#ffb3d9",
    ],
    bests: { bowling: 190 },
    fishJournal: { boardwalk: { Pompano: 2.1 } },
  });
  await page.goto(VELVET);
  await (await fromMenu(page, "Collections")).click();
  const panel = page.getByRole("dialog", { name: "Collections" });
  await expect(panel).toContainText(/Places · 1 of \d+/);
  await expect(
    panel.getByRole("list", { name: "Places visited" }),
  ).toContainText("The Velvet Room");
  expect(
    (await new AxeBuilder({ page }).include(".collections-panel").analyze())
      .violations,
  ).toEqual([]);
  await panel.getByRole("button", { name: "Sets" }).click();
  const y2k = panel.getByRole("listitem").filter({ hasText: "Y2K princess" });
  await y2k.getByRole("button", { name: "Claim" }).click();
  await expect(y2k).toContainText("Claimed");
  await expect(page.getByText("220 coins")).toBeVisible();
  await panel.getByRole("button", { name: "Stickers" }).click();
  await expect(
    panel.getByRole("listitem").filter({ hasText: "Bowling" }),
  ).toContainText("grade S");
  await panel.getByRole("button", { name: "Fishing", exact: true }).click();
  const pier = panel.getByRole("region", { name: "Boardwalk Pier" });
  await expect(pier).toContainText("Boardwalk Pier · 1/4");
  await expect(
    pier.getByRole("listitem").filter({ hasText: "Pompano" }),
  ).toContainText("Best 2.1 kg");
  await expect(
    pier.getByRole("listitem").filter({ hasText: "Sea bass" }),
  ).toContainText("Undiscovered");
});

test("a part of the game that fails to load offers a reload, not a blank page", async ({
  page,
}) => {
  // a deploy deleted the chunk this tab points at, and the one reload in
  // main.tsx has been spent
  await page.route("**/src/client/city/CityScene.tsx*", (route) =>
    route.abort(),
  );
  await page.goto(`${LOW}&room=city`);
  await expect(page.getByRole("alert")).toContainText("didn't load");
  await expect(page.getByRole("button", { name: "Reload" })).toBeVisible();
});

test("the daily streak calendar takes focus when it opens and hands it back to the Menu on close", async ({
  page,
}) => {
  test.setTimeout(300_000);
  await page.goto(VELVET);
  await (await fromMenu(page, "Daily streak")).click();
  await expect(
    page.getByRole("heading", { name: "Daily streak" }),
  ).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog", { name: "Daily streak" })).toHaveCount(
    0,
  );
  await expect(
    page.getByRole("button", { name: "Menu", exact: true }),
  ).toBeFocused();
});

test("the streak milestone card keeps focus on its button until it is dismissed", async ({
  page,
}) => {
  test.setTimeout(300_000);
  // two days running up to yesterday: opening today makes day 3 (days are
  // counted since the epoch in UTC, as the game does)
  const today = Math.floor(Date.now() / 86_400_000);
  await seedSave(page, {
    streak: {
      count: 2,
      best: 2,
      last: today - 1,
      days: [today - 2, today - 1],
      frozen: [],
      freezeWeek: -1,
    },
  });
  await page.goto(VELVET);
  const card = page.getByRole("dialog", { name: "Streak milestone" });
  const close = card.getByRole("button", { name: "Close streak milestone" });
  const done = card.getByRole("button", { name: "Keep it burning" });
  await expect(done).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(close).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await expect(done).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(card).toHaveCount(0);
});

test("dismissing a milestone card over the streak calendar gives focus back to Close", async ({
  page,
}) => {
  test.setTimeout(300_000);
  const { close, card } = await milestoneOverCalendar(page);
  await card.getByRole("button", { name: "Keep it burning" }).click();
  await expect(card).toHaveCount(0);
  await expect(close).toBeFocused();
});

test("Escape over a milestone card and the streak calendar closes both and focuses Menu", async ({
  page,
}) => {
  test.setTimeout(300_000);
  const { calendar, card } = await milestoneOverCalendar(page);
  await page.keyboard.press("Escape");
  await expect(card).toHaveCount(0);
  await expect(calendar).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Menu", exact: true }),
  ).toBeFocused();
});

test("an NPC who knows you greets you as someone back from afar, by name, and remembers today", async ({
  page,
}) => {
  const errors = collectErrors(page);
  const today = Math.floor(Date.now() / 86_400_000);
  await seedSave(page, {
    name: "Dana",
    npcs: { "piercing:vix": { visits: 6, last: today - 20 } },
  });
  await page.goto(`${LOW}&room=piercing&time=12:00&date=2026-12-23`);
  // her greeting is one of her "back after a long time" lines, with the name filled in
  const returning = (piercerBank["greeting-returning"] ?? []).map((entry) =>
    fillPlaceholders(typeof entry === "string" ? entry : entry.text, {
      name: "Dana",
    }),
  );
  const bubble = page.locator(".bubble");
  await expect(bubble).toBeVisible({ timeout: 150_000 });
  expect(returning).toContain(
    ((await bubble.textContent()) ?? "").replace(/^Vix: /, ""),
  );
  // the meeting is saved: one more visit, last seen today
  await expect
    .poll(async () => (await readSave(page)).npcs?.["piercing:vix"])
    .toEqual({ visits: 7, last: today });
  expect(errors).toEqual([]);
});

// The "panel kit" tests below check the shared panel frame (ui/panels): the
// header stays reachable, controls stay inside the viewport, and close or
// reload buttons stay tappable at phone sizes.
test("panel kit: a tall station scrolls within its frame", async ({ page }) => {
  // short desktop height, so the station is taller than the frame
  await page.setViewportSize({ width: 1280, height: 600 });
  await openPanelRoom(page, "Go to Espresso Lab");
  const station = page.getByRole("region", { name: "Barista station" });
  await station.getByRole("button", { name: "Start a shift" }).click();
  const leave = station.getByRole("button", { name: "Clock out" });
  await leave.scrollIntoViewIfNeeded();
  const bounds = await station.boundingBox();
  expect(bounds).not.toBeNull();
  expect(bounds?.y).toBeGreaterThanOrEqual(96);
  expect((bounds?.y ?? 0) + (bounds?.height ?? 0)).toBeLessThanOrEqual(496);
  await expect(
    station.getByRole("heading", { name: "Barista station" }),
  ).toBeVisible();
  await leave.click();
  await expect(
    station.getByRole("button", { name: "Start a shift" }),
  ).toBeVisible();
});

test("panel kit: Collections stays dismissible after resizing to a phone", async ({
  page,
}) => {
  await page.goto(VELVET);
  await (await fromMenu(page, "Collections")).click();
  const book = page.getByRole("dialog", { name: "Collections" });
  await expect(book).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(book).toHaveAttribute("data-dock", "bottom");
  const closeBounds = await book
    .getByRole("button", { name: "Close", exact: true })
    .boundingBox();
  expect(closeBounds?.height).toBeGreaterThanOrEqual(44);
  expect(closeBounds?.width).toBeGreaterThanOrEqual(44);
  await expect(canvasOf(page)).toHaveAttribute("data-frames", "10");
  await page.screenshot({
    path: "test-results/panel-kit-collections-phone.png",
  });
  await book.getByRole("button", { name: "Stickers", exact: true }).click();
  await book.getByRole("button", { name: "Close", exact: true }).click();
  await expect(book).toHaveCount(0);
});

test("panel kit: the apartment grid keeps every column inside its frame", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openPanelRoom(page, "Go to Apartment");
  const apartment = page.getByRole("region", {
    name: "Decorate your apartment",
  });
  await expect(apartment).toBeVisible();
  const grids = apartment.locator(".home-grid");
  expect(await grids.count()).toBeGreaterThan(0);
  for (const grid of await grids.all()) {
    expect(await grid.getByRole("button").count()).toBeGreaterThan(0);
    expect(
      await grid.evaluate((element) => {
        const bounds = element.getBoundingClientRect();
        return Array.from(element.querySelectorAll("button")).every((cell) => {
          const box = cell.getBoundingClientRect();
          return box.left >= bounds.left && box.right <= bounds.right + 1;
        });
      }),
    ).toBe(true);
  }
  await expect(canvasOf(page)).toHaveAttribute("data-frames", "10");
  await page.screenshot({ path: "test-results/panel-kit-apartment-phone.png" });
  await page.setViewportSize({ width: 640, height: 220 });
  const shortBounds = await apartment.evaluate((element) => {
    const { top, bottom, height } = element.getBoundingClientRect();
    return { top, bottom, height };
  });
  expect(shortBounds.top).toBeGreaterThanOrEqual(0);
  expect(shortBounds.bottom).toBeLessThanOrEqual(220);
  expect(shortBounds.height).toBeGreaterThan(
    await apartment
      .locator(".ui-panel-head")
      .evaluate((head) => head.getBoundingClientRect().height),
  );
  expect(
    await apartment
      .locator(".ui-panel-body")
      .evaluate((body) => body.clientHeight),
  ).toBeGreaterThan(0);
  await apartment
    .getByRole("button", { name: "Door: locked", exact: true })
    .click();
  await expect(
    apartment.getByRole("button", { name: "Door: unlocked", exact: true }),
  ).toBeVisible();
  await page.screenshot({ path: "test-results/panel-kit-apartment-short.png" });
});

test("panel kit: a failed apartment panel keeps Reload inside the viewport", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await page.route("**/src/client/ui/panels/ApartmentPanel.tsx*", (route) =>
    route.abort(),
  );
  await openPanelRoom(page, "Go to Apartment");
  const warning = page.getByRole("alert");
  await expect(warning).toContainText("didn't load");
  const reload = warning.getByRole("button", { name: "Reload", exact: true });
  await expect(reload).toBeVisible();
  const bounds = await reload.boundingBox();
  expect(bounds?.y).toBeGreaterThanOrEqual(0);
  expect((bounds?.y ?? 0) + (bounds?.height ?? 0)).toBeLessThanOrEqual(800);
  expect((bounds?.x ?? 0) + (bounds?.width ?? 0)).toBeLessThanOrEqual(320);
});

test("panel kit: the guard's card table stays clear of the jail frame", async ({
  page,
}) => {
  await seedSave(page, { jail: { endsAt: Date.now() + 900_000 }, coins: 0 });
  await page.goto(STILL);
  const sentence = page.getByRole("region", { name: "Your sentence" });
  await sentence
    .getByRole("button", { name: "Play cards with the guard" })
    .click();
  const table = page.getByRole("region", { name: "Crazy Eights" });
  await table.getByRole("button", { name: "Draw", exact: true }).click();
  const homeBounds = await sentence.boundingBox();
  const tableBounds = await table.boundingBox();
  expect(tableBounds?.x).toBeGreaterThan(
    (homeBounds?.x ?? 0) + (homeBounds?.width ?? 0),
  );
  expect((tableBounds?.x ?? 0) + (tableBounds?.width ?? 0)).toBeLessThanOrEqual(
    1280,
  );
  await table.getByRole("button", { name: "Fold", exact: true }).click();
  await expect(table).toHaveCount(0);
});

test("panel kit: painting swatches keep their compact geometry on a phone", async ({
  page,
}) => {
  await openPanelRoom(page, "Go to Gallery 44");
  const easel = page.getByRole("region", { name: "Easel" });
  await easel.getByRole("button", { name: "Paint at the easel" }).click();
  await page.setViewportSize({ width: 390, height: 844 });
  const swatches = easel
    .getByRole("group", { name: "Paints" })
    .locator('button[aria-pressed="false"]');
  await expect(swatches.first()).toBeVisible();
  for (const swatch of await swatches.all()) {
    const bounds = await swatch.boundingBox();
    expect(bounds?.width).toBe(22);
    expect(bounds?.height).toBe(22);
  }
});

test("panel kit: an update and a prize keep both controls reachable", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto(STILL);
  await page.evaluate(async () => {
    const source = "/src/client/serviceWorker.ts";
    const module: unknown = await import(/* @vite-ignore */ source);
    if (
      typeof module !== "object" ||
      module === null ||
      !("update" in module) ||
      typeof module.update !== "object" ||
      module.update === null ||
      !("set" in module.update) ||
      typeof module.update.set !== "function"
    )
      throw new Error("Update store unavailable");
    // Only the offer is under test; no service worker is registered or applied.
    // ({ waiting: {} } is the store's "an update is waiting" shape.)
    Reflect.apply(module.update.set, module.update, [{ waiting: {} }]);
    const prizeSource = "/src/client/ui/state/prizeDesk.ts";
    const prize: unknown = await import(/* @vite-ignore */ prizeSource);
    if (
      typeof prize !== "object" ||
      prize === null ||
      !("award" in prize) ||
      typeof prize.award !== "function"
    )
      throw new Error("Prize desk unavailable");
    Reflect.apply(prize.award, prize, ["bowling", 190]);
  });
  const prize = page.getByRole("status", { name: "Prize", exact: true });
  const offer = page.getByRole("status", {
    name: "Update available",
    exact: true,
  });
  await expect(prize).toBeVisible();
  await expect(
    offer.getByRole("button", { name: "Reload", exact: true }),
  ).toBeVisible();
  expect(
    await offer
      .locator(".ui-panel-body")
      .evaluate((body) => body.scrollWidth <= body.clientWidth),
  ).toBe(true);
  const prizeBounds = await prize.boundingBox();
  const offerBounds = await offer.boundingBox();
  expect(offerBounds?.y).toBeGreaterThanOrEqual(
    (prizeBounds?.y ?? 0) + (prizeBounds?.height ?? 0),
  );
  await expect(canvasOf(page)).toHaveAttribute("data-frames", "10");
  await page.screenshot({ path: "test-results/panel-kit-update-phone.png" });
  await prize.getByRole("button", { name: "Close prize" }).click();
  await expect(prize).toHaveCount(0);
  await expect(
    offer.getByRole("button", { name: "Reload", exact: true }),
  ).toBeVisible();
});

test("panel kit: Garden tabs reserve space above controls at desktop and phone widths", async ({
  page,
}) => {
  await openPanelRoom(page, "Go to Community Garden");
  const panel = page.getByRole("region", { name: "Community Garden" });
  const tabs = page.getByRole("group", { name: "Garden options" });
  await expect(panel).toBeVisible();
  for (const width of [1280, 390]) {
    await page.setViewportSize({ width, height: 844 });
    const seedBounds = await panel.locator(".seed-selector").boundingBox();
    const tabBounds = await tabs.boundingBox();
    expect((tabBounds?.y ?? 0) + (tabBounds?.height ?? 0)).toBeLessThanOrEqual(
      seedBounds?.y ?? 0,
    );
    await tabs.getByRole("button", { name: "Produce Shed" }).click();
    await expect(
      panel.getByText("Tool Shed & Fresh Produce Storage"),
    ).toBeVisible();
    await tabs.getByRole("button", { name: "Raised Beds" }).click();
  }
  await panel
    .getByRole("button", { name: "Plant Heirloom Tomato on bed 1" })
    .click();
  await expect(
    panel.getByRole("button", { name: "Water bed 1" }),
  ).toBeVisible();
  await expect(canvasOf(page)).toHaveAttribute("data-frames", "10");
  await page.screenshot({ path: "test-results/panel-kit-garden-phone.png" });
});

test("panel kit: selected Farm and Garden tabs retain the frame text contrast", async ({
  page,
}) => {
  for (const room of ["farm", "garden"]) {
    await openPanelRoom(
      page,
      room === "farm" ? "Go to Sunny Acres Farm" : "Go to Community Garden",
    );
    const tabs = page.getByRole("group", {
      name: room === "farm" ? "Farm options" : "Garden options",
    });
    const selected = tabs.locator('button[aria-pressed="true"]');
    await expect(selected).toBeVisible();
    const frame = page.locator(".room-game-panel");
    await expect(frame).toBeVisible();
    const frameColor = await frame.evaluate(
      (element) => getComputedStyle(element).color,
    );
    const textColor = await selected.evaluate(
      (button) => getComputedStyle(button).color,
    );
    expect(textColor).toBe(frameColor);
    await expect(canvasOf(page)).toHaveAttribute("data-frames", "10");
    await page.screenshot({ path: `test-results/panel-kit-${room}-tabs.png` });
  }
});

test("panel kit: a failed shelf keeps Reload and Continue inside a narrow card", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await page.route("**/src/client/ui/panels/ShopliftPanel.tsx*", (route) =>
    route.abort(),
  );
  await page.goto(`${STILL}&room=apartment`);
  await page.getByRole("button", { name: "Practice at the shelf" }).click();
  const warning = page.getByRole("alert");
  await expect(warning).toContainText("didn't load");
  for (const name of ["Reload", "Continue"]) {
    const bounds = await warning
      .getByRole("button", { name, exact: true })
      .boundingBox();
    expect(bounds?.x).toBeGreaterThanOrEqual(0);
    expect((bounds?.x ?? 0) + (bounds?.width ?? 0)).toBeLessThanOrEqual(320);
  }
  expect(
    await warning
      .locator(".ui-panel-body")
      .evaluate((body) => body.scrollWidth <= body.clientWidth),
  ).toBe(true);
  await expect(canvasOf(page)).toHaveAttribute("data-frames", "10");
  await page.screenshot({ path: "test-results/panel-kit-reload-phone.png" });
  await warning.getByRole("button", { name: "Continue", exact: true }).click();
  await expect(warning).toHaveCount(0);
});
