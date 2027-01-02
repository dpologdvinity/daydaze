// Playwright end-to-end tests for the avatar systems: the dressing room
// ("Get the look" drawer and its tabs), saved looks, the closet (slot-by-slot
// garments, search, favorites, saved outfits, unowned items that open their
// shop), face shapes and makeup codes, hair, body, pronouns and wheelchair
// picks, keyboard navigation (roving focus in radio groups), the failed-load
// reload card, and the Character Lab dev tool (`/?lab=character`).
// Client suite spec (e2e/config/playwright.config.ts).
//
// Waits are on canvas `data-*` attributes (`data-studio` = "ready" once the
// dressing studio mounted, `data-avatar`, `data-lab-ready`, `data-frames`) and
// on the stored save (`readSave`, or the raw localStorage text) with
// `expect.poll`, since saves are written a beat after a click. Never
// waitForTimeout. The look's compact "codes" (`look.makeup`, `look.face`, ...)
// are fixed-width digit strings; the comments next to each poll name the
// digit positions. Tests tagged `@avatar` (or `@net`) in their title are the
// smoke set scripts/select-tests.ts prefers for broad avatar changes.
import { expect, test } from "@playwright/test";
import { BROWS } from "../src/game/avatar/look.ts";
import {
  STILL,
  VELVET,
  readSave,
  setPassenger,
  collectErrors,
  skipOnboarding,
  canvasOf,
  glbWithEmbeddedTexture,
} from "./client-helpers.ts";
import { recordTestMap } from "./test-map.ts";

// on main, record which files each test loads (e2e/test-map.ts), and cap retry timeouts
recordTestMap(test);

test.beforeEach(async ({ page }) => {
  await skipOnboarding(page);
});

test("passenger rides close the dressing room and block reopening @net", async ({
  page,
}) => {
  await page.goto(VELVET);
  const toggle = page.getByRole("button", {
    name: "Dressing room",
    exact: true,
  });
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  // Inject a passenger transition without requiring a second online browser.
  await setPassenger(page, "test-driver");
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await expect(toggle).toBeDisabled();
  await setPassenger(page, null);
  await expect(toggle).toBeEnabled();
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
});

test("saved character looks restore every customization after reload @avatar", async ({
  page,
}) => {
  test.setTimeout(300_000);
  await page.goto(VELVET);
  await page
    .getByRole("button", { name: "Dressing room", exact: true })
    .click();
  await expect(canvasOf(page)).toHaveAttribute("data-studio", "ready", {
    timeout: 150_000,
  });
  const saveButton = page.getByRole("button", {
    name: "Save this look",
    exact: true,
  });
  await saveButton.click();
  await expect(
    page
      .getByRole("region", { name: "Saved looks", exact: true })
      .getByRole("status"),
  ).toContainText("Give the look a name first.");
  await page.getByRole("tab", { name: "Hair", exact: true }).click();
  const hair = page.getByRole("textbox", {
    name: "Hair color hex",
    exact: true,
  });
  await hair.fill("#123456");
  await expect
    .poll(() => readSave(page).then((s) => s.look?.hairColor))
    .toBe("#123456");
  await page.getByRole("tab", { name: "Body", exact: true }).click();
  await page.getByRole("slider", { name: "Height", exact: true }).press("End");
  await expect.poll(() => readSave(page).then((s) => s.body?.height)).toBe(100);
  const original = await readSave(page);
  await page
    .getByRole("textbox", { name: "Look name", exact: true })
    .fill("Evening");
  await saveButton.click();
  await expect(
    page.getByRole("button", { name: "Load look Evening", exact: true }),
  ).toBeVisible();
  await page.getByRole("slider", { name: "Height", exact: true }).press("Home");
  await page.getByRole("tab", { name: "Hair", exact: true }).click();
  await hair.fill("#abcdef");
  await expect
    .poll(() => readSave(page).then((s) => s.look?.hairColor))
    .toBe("#abcdef");
  await page.reload();
  await expect(
    page.getByRole("button", { name: "Load look Evening", exact: true }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Load look Evening", exact: true })
    .click();
  await expect
    .poll(() =>
      readSave(page).then((s) => ({
        look: s.look,
        body: s.body,
        swim: s.swim,
      })),
    )
    .toEqual({ look: original.look, body: original.body, swim: original.swim });
  await expect(canvasOf(page)).toHaveAttribute("data-studio", "ready", {
    timeout: 150_000,
  });
  await page.screenshot({ path: "test-results/saved-looks-desktop.png" });
  // Saving the same name replaces its snapshot without adding another entry.
  await page.getByRole("tab", { name: "Hair", exact: true }).click();
  await hair.fill("#654321");
  await page
    .getByRole("textbox", { name: "Look name", exact: true })
    .fill("evening");
  await saveButton.click();
  await expect(
    page
      .getByRole("region", { name: "Saved looks", exact: true })
      .getByRole("listitem"),
  ).toHaveCount(1);
  await hair.fill("#abcdef");
  await page
    .getByRole("button", { name: "Load look evening", exact: true })
    .click();
  await expect(hair).toHaveValue("#654321");
  await page.setViewportSize({ width: 390, height: 844 });
  await page
    .getByRole("button", { name: "Load look evening", exact: true })
    .scrollIntoViewIfNeeded();
  await page.screenshot({ path: "test-results/saved-looks-phone.png" });
  await page
    .getByRole("button", { name: "Delete look evening", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Load look evening", exact: true }),
  ).toHaveCount(0);
  await page.reload();
  await expect(
    page.getByRole("region", { name: "Saved looks", exact: true }),
  ).toContainText("No saved looks yet.");
});

test("arrow keys pan the dressing room view, but not while a slider has focus", async ({
  page,
}) => {
  test.setTimeout(300_000);
  const errors = collectErrors(page);
  await page.goto(VELVET);
  await page
    .getByRole("button", { name: "Dressing room", exact: true })
    .click();
  await expect(canvasOf(page)).toHaveAttribute("data-studio", "ready", {
    timeout: 150_000,
  });
  // The view's keyboard pan as "x,y" (the canvas's data-key-pan, default "0,0").
  const panOf = () => canvasOf(page).evaluate((c) => c.dataset.keyPan ?? "0,0");
  await page.keyboard.down("ArrowUp");
  await expect
    .poll(async () => Number((await panOf()).split(",")[1]))
    .toBeGreaterThan(0);
  await page.keyboard.up("ArrowUp");
  // a focused slider keeps its arrow keys
  const slider = page.getByRole("slider", { name: "Nose length", exact: true });
  await slider.focus();
  const before = await panOf();
  // hold the key across several frames: the view must not move
  await page.keyboard.down("ArrowDown");
  await page.evaluate(
    () =>
      new Promise<void>((done) => {
        let frames = 0;
        const tick = () =>
          ++frames < 5 ? requestAnimationFrame(tick) : done();
        requestAnimationFrame(tick);
      }),
  );
  await page.keyboard.up("ArrowDown");
  expect(await panOf()).toBe(before);
  expect(errors).toEqual([]);
});

test("the dressing room can freeze and resume the doll's movement", async ({
  page,
}) => {
  test.setTimeout(300_000);
  const errors = collectErrors(page);
  await page.goto(VELVET);
  await page
    .getByRole("button", { name: "Dressing room", exact: true })
    .click();
  await expect(canvasOf(page)).toHaveAttribute("data-studio", "ready", {
    timeout: 150_000,
  });
  await page.getByRole("button", { name: "Freeze pose", exact: true }).click();
  const resume = page.getByRole("button", {
    name: "Resume movement",
    exact: true,
  });
  await expect(resume).toHaveAttribute("aria-pressed", "true");
  await resume.click();
  await expect(
    page.getByRole("button", { name: "Freeze pose", exact: true }),
  ).toHaveAttribute("aria-pressed", "false");
  expect(errors).toEqual([]);
});

test("dressing room isolates the character and saves unrestricted colors @avatar", async ({
  page,
}) => {
  test.setTimeout(300_000);
  const errors = collectErrors(page);
  await page.goto(VELVET);
  await page
    .getByRole("button", { name: "Dressing room", exact: true })
    .click();
  await expect(canvasOf(page)).toHaveAttribute("data-studio", "ready", {
    timeout: 150_000,
  });
  // skin is a free color like the others (#1670), with its own hex field
  await expect(
    page.locator('input[type="color"][aria-label*="skin"]'),
  ).toHaveCount(1);
  await page
    .getByRole("textbox", { name: "Skin tone hex", exact: true })
    .fill("#8b5a3c");
  await page
    .getByRole("slider", { name: "Nose length", exact: true })
    .press("End");
  await expect(
    page.getByRole("slider", { name: "Nose length", exact: true }),
  ).toHaveValue("1");
  await page
    .getByRole("textbox", { name: "Eye color hex", exact: true })
    .fill("#12ab34");
  await page.getByRole("tab", { name: "Hair", exact: true }).click();
  await page
    .getByRole("textbox", { name: "Hair color hex", exact: true })
    .fill("#7ee8a2");
  await page.getByRole("tab", { name: "Makeup", exact: true }).click();
  await page
    .getByRole("textbox", { name: "Lipstick hex", exact: true })
    .fill("#cc1234");
  await page
    .getByRole("textbox", { name: "Blush hex", exact: true })
    .fill("#aa5678");
  await page.getByRole("tab", { name: "Outfit", exact: true }).click();
  await page
    .getByRole("textbox", { name: "Outfit color hex", exact: true })
    .fill("#c9a227");
  await expect
    .poll(() =>
      readSave(page).then(({ look }) => {
        return [
          look?.skin,
          look?.hairColor,
          look?.outfitColor,
          look?.lips,
          look?.face?.split("|")[1],
          look?.makeup?.split("|")[1],
        ];
      }),
    )
    .toEqual([
      "#8b5a3c",
      "#7ee8a2",
      "#c9a227",
      "#cc1234",
      "#12ab34",
      "#aa5678",
    ]);
  const outfitImages = page
    .getByRole("radiogroup", { name: "Outfit", exact: true })
    .locator("img:not([hidden])");
  await expect(outfitImages).not.toHaveCount(0);
  await expect
    .poll(() =>
      outfitImages.evaluateAll(
        (items) =>
          items.length >= 6 &&
          items
            .slice(0, 6)
            .every(
              (item) =>
                item instanceof HTMLImageElement &&
                item.complete &&
                item.naturalWidth > 0 &&
                !item.hidden,
            ),
      ),
    )
    .toBe(true);
  await page.screenshot({ path: "test-results/dressing-studio-desktop.png" });
  await page.reload();
  await expect(canvasOf(page)).toHaveAttribute("data-studio", "ready", {
    timeout: 150_000,
  });
  await expect(
    page.getByRole("slider", { name: "Nose length", exact: true }),
  ).toHaveValue("1");
  await page.getByRole("tab", { name: "Hair", exact: true }).click();
  await expect(
    page.getByRole("textbox", { name: "Hair color hex", exact: true }),
  ).toHaveValue("#7ee8a2");
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(canvasOf(page)).toHaveAttribute("data-studio", "ready");
  const hairImages = page
    .getByRole("radiogroup", { name: "Hair style", exact: true })
    .locator("img:not([hidden])");
  await expect(hairImages).not.toHaveCount(0);
  await expect
    .poll(() =>
      hairImages.evaluateAll(
        (items) =>
          items.length >= 4 &&
          items
            .slice(0, 4)
            .every(
              (item) =>
                item instanceof HTMLImageElement &&
                item.complete &&
                item.naturalWidth > 0 &&
                !item.hidden,
            ),
      ),
    )
    .toBe(true);
  await page.screenshot({ path: "test-results/dressing-studio-phone.png" });
  await page
    .getByRole("button", { name: "Close dressing room", exact: true })
    .click();
  await expect(canvasOf(page)).not.toHaveAttribute("data-studio");
  expect(errors).toEqual([]);
});

test("character lab view tools pan with arrow keys, draw wireframe, isolate a piece, spin and save a transparent shot", async ({
  page,
}) => {
  test.setTimeout(300_000);
  const errors = collectErrors(page);
  await page.goto("/?lab=character&quality=low");
  await expect(page.locator("canvas")).toHaveAttribute(
    "data-lab-ready",
    "true",
    { timeout: 150_000 },
  );
  await page.keyboard.down("ArrowUp");
  await expect
    .poll(() =>
      page
        .locator("canvas")
        .evaluate((c) => Number((c.dataset.keyPan ?? "0,0").split(",")[1])),
    )
    .toBeGreaterThan(0);
  await page.keyboard.up("ArrowUp");
  await page.getByLabel("View", { exact: true }).selectOption("wireframe");
  await page.getByLabel("Turntable").check();
  await page.evaluate(
    () =>
      new Promise<void>((done) =>
        requestAnimationFrame(() => requestAnimationFrame(() => done())),
      ),
  );
  await page.locator("canvas").screenshot({
    path: test.info().outputPath("character-lab-wireframe.png"),
  });
  await page.getByLabel("Turntable").uncheck();
  await page.getByLabel("View", { exact: true }).selectOption("shaded");
  await page.getByRole("button", { name: "Hair", exact: true }).click();
  await expect(page.getByLabel("Piece", { exact: true })).not.toHaveValue("");
  await page.getByLabel("Show only the selected piece").check();
  await page.evaluate(
    () =>
      new Promise<void>((done) =>
        requestAnimationFrame(() => requestAnimationFrame(() => done())),
      ),
  );
  await page.locator("canvas").screenshot({
    path: test.info().outputPath("character-lab-isolated.png"),
  });
  const download = page.waitForEvent("download");
  await page
    .getByRole("button", { name: "Screenshot (transparent)", exact: true })
    .click();
  expect((await download).suggestedFilename()).toBe(
    "daydaze-character-lab-transparent.png",
  );
  expect(errors).toEqual([]);
});

test("character lab imports a GLB with an embedded texture past the external-URL guard", async ({
  page,
}) => {
  const errors = collectErrors(page);
  await page.goto("/?lab=character&quality=low");
  await expect(page.locator("canvas")).toHaveAttribute(
    "data-lab-ready",
    "true",
  );
  await page.getByRole("button", { name: "Imported GLB", exact: true }).click();
  await page.getByLabel("Import GLB", { exact: true }).setInputFiles({
    name: "textured.glb",
    mimeType: "model/gltf-binary",
    buffer: glbWithEmbeddedTexture(),
  });
  await expect(page.getByRole("status")).toContainText("textured.glb:");
  expect(errors).toEqual([]);
});

test("character lab splits a hair mesh into pieces and merges them back", async ({
  page,
}) => {
  test.setTimeout(300_000);
  const errors = collectErrors(page);
  await page.goto("/?lab=character&quality=low");
  await expect(page.locator("canvas")).toHaveAttribute(
    "data-lab-ready",
    "true",
    { timeout: 150_000 },
  );
  await page.getByRole("button", { name: "Hair", exact: true }).click();
  await expect(page.getByLabel("Piece", { exact: true })).not.toHaveValue("");
  const meshes = page.getByLabel("Whole piece or individual mesh", {
    exact: true,
  });
  const before = await meshes.locator("option").count();
  await meshes.selectOption({ index: 1 });
  await page
    .getByRole("button", { name: "Split: loose pieces", exact: true })
    .click();
  await expect
    .poll(() => meshes.locator("option").count())
    .toBeGreaterThan(before);
  await expect(
    page.getByRole("button", { name: "Merge the pieces back", exact: true }),
  ).toBeVisible();
  await page.evaluate(
    () =>
      new Promise<void>((done) =>
        requestAnimationFrame(() => requestAnimationFrame(() => done())),
      ),
  );
  await page.locator("canvas").screenshot({
    path: test.info().outputPath("character-lab-split.png"),
  });
  await page
    .getByRole("button", { name: "Merge the pieces back", exact: true })
    .click();
  await expect.poll(() => meshes.locator("option").count()).toBe(before);
  expect(errors).toEqual([]);
});

test("character lab edits parts and proportions, imports GLBs and preserves the game save", async ({
  page,
}) => {
  const errors = collectErrors(page);
  await page.addInitScript(() => {
    localStorage.setItem(
      "daydaze-save-v1",
      JSON.stringify({ onboarded: true, coins: 417, wardrobe: ["hair-bob"] }),
    );
  });
  await page.goto("/?lab=character&quality=low");
  await expect(
    page.getByRole("heading", { name: "Character Lab", exact: true }),
  ).toBeVisible();
  await expect(page.locator("#boot-veil")).toHaveCount(0);
  await expect(page.locator("canvas")).toHaveAttribute(
    "data-lab-ready",
    "true",
  );
  await page.screenshot({
    path: test.info().outputPath("character-lab-studio.png"),
  });
  const gameSave = await page.evaluate(() =>
    localStorage.getItem("daydaze-save-v1"),
  );
  await page.getByRole("button", { name: "Hair", exact: true }).click();
  await expect(page.getByLabel("Piece", { exact: true })).not.toHaveValue("");
  await page.getByLabel("Move X value", { exact: true }).fill("0.04");
  await page
    .getByLabel("Adjust opacity (0 = invisible)", { exact: true })
    .check();
  await page
    .getByLabel("Opacity (0 = invisible) value", { exact: true })
    .fill("0.4");
  await page
    .getByRole("button", { name: "Review generated source", exact: true })
    .click();
  await expect(page.getByLabel("Generated appearance source")).toContainText(
    '"opacity": 0.4',
  );
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(
    page.getByLabel("Opacity (0 = invisible) value", { exact: true }),
  ).toHaveValue("1");
  await page.getByRole("button", { name: "Redo", exact: true }).click();
  await expect(
    page.getByLabel("Opacity (0 = invisible) value", { exact: true }),
  ).toHaveValue("0.4");
  await page.getByRole("button", { name: "Character", exact: true }).click();
  await page.getByText("Extra body proportions", { exact: true }).click();
  await page.getByLabel("Head size value", { exact: true }).fill("1.15");
  await expect(page.getByLabel("Generated appearance source")).toContainText(
    "mixamorigHead",
  );
  await page.getByRole("button", { name: "Jewelry", exact: true }).click();
  await page
    .getByLabel("Left earlobe", { exact: true })
    .selectOption("hoop-small");
  await expect(
    page.getByLabel("Piece", { exact: true }).locator("option"),
  ).toContainText(["Choose a piece", "Left earlobe: Small hoop"]);
  await page
    .getByLabel("Piece", { exact: true })
    .selectOption("jewelry:lobeL:hoop-small");
  await page.getByLabel("Size X value", { exact: true }).fill("1.2");
  await page.getByRole("button", { name: "Imported GLB", exact: true }).click();
  await page
    .getByLabel("Import GLB", { exact: true })
    .setInputFiles("public/models/doll/hair-bob.glb");
  await expect(page.getByRole("status")).toContainText("hair-bob.glb:");
  await page.getByLabel("Move Y value", { exact: true }).fill("0.05");
  await page.getByLabel("Override original color", { exact: true }).check();
  await page.getByLabel("Piece color", { exact: true }).fill("#bb55ff");
  await page.getByLabel("Preset name", { exact: true }).fill("Hair experiment");
  await page.getByRole("button", { name: "Save preset", exact: true }).click();
  await expect(page.getByRole("status")).toContainText("Saved preset");
  const draft = await page.evaluate(() =>
    localStorage.getItem("daydaze:character-lab:presets:v1"),
  );
  expect(draft).toContain("#bb55ff");
  expect(
    await page.evaluate(() => localStorage.getItem("daydaze-save-v1")),
  ).toBe(gameSave);
  await page.getByRole("button", { name: "How to use", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "A small character editor" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "How to use", exact: true }).click();
  await page.screenshot({
    path: test.info().outputPath("character-lab-imported-hair.png"),
  });
  expect(errors).toEqual([]);
});

test("the closet mixes garments slot by slot, and a one-piece replaces top and bottom @avatar", async ({
  page,
}) => {
  test.setTimeout(300_000);
  const errors = collectErrors(page);
  await page.goto(VELVET);
  await page
    .getByRole("button", { name: "Dressing room", exact: true })
    .click();
  await expect(canvasOf(page)).toHaveAttribute("data-studio", "ready", {
    timeout: 150_000,
  });
  await page.getByRole("tab", { name: "Outfit", exact: true }).click();
  // Chooses `item` in the closet's `slot` row (a radiogroup).
  const pick = (slot: string, item: string) =>
    page
      .getByRole("radiogroup", { name: slot, exact: true })
      .getByRole("radio", { name: item, exact: true })
      .click();
  await pick("Top", "Striped shirt");
  await pick("Bottom", "Pencil skirt");
  await pick("Outerwear", "Puffer jacket");
  await page
    .getByRole("textbox", { name: "Bottom color hex", exact: true })
    .fill("#3a5a8a");
  // The saved `wear` code: "item#color+item#color..." per worn slot.
  const wear = () => readSave(page).then(({ look }) => look?.wear);
  const hex = "#[0-9a-f]{6}";
  await expect
    .poll(wear)
    .toMatch(
      new RegExp(`^pencil-skirt#3a5a8a\\+striped-shirt${hex}\\+puffer${hex}$`),
    );
  await expect(canvasOf(page)).toHaveAttribute("data-avatar", "ready", {
    timeout: 120_000,
  });
  // a one-piece takes the top and bottom off; the jacket stays, then comes off
  await pick("One-piece", "Bib overalls");
  await expect
    .poll(wear)
    .toMatch(new RegExp(`^overalls${hex}\\+puffer${hex}$`));
  await pick("Outerwear", "None");
  await expect.poll(wear).toMatch(new RegExp(`^overalls${hex}$`));
  // a top over the one-piece brings back separates
  await pick("Top", "Striped shirt");
  await expect
    .poll(wear)
    .toMatch(new RegExp(`^skinny-jeans${hex}\\+striped-shirt${hex}$`));
  await expect(canvasOf(page)).toHaveAttribute("data-avatar", "ready", {
    timeout: 120_000,
  });
  expect(errors).toEqual([]);
});

test("the closet searches and filters garments, keeps favorites and saves outfits @avatar", async ({
  page,
}) => {
  test.setTimeout(300_000);
  const errors = collectErrors(page);
  await page.goto(VELVET);
  await page
    .getByRole("button", { name: "Dressing room", exact: true })
    .click();
  await expect(canvasOf(page)).toHaveAttribute("data-studio", "ready", {
    timeout: 150_000,
  });
  await page.getByRole("tab", { name: "Outfit", exact: true }).click();
  const top = page.getByRole("radiogroup", { name: "Top", exact: true });
  const tiles = top.getByRole("radio");
  const all = await tiles.count();
  const striped = top.getByRole("radio", { name: "Striped shirt" });
  const stripedPreview = striped.locator("img");
  await expect(stripedPreview).toHaveAttribute(
    "src",
    "/closet/garment-striped-shirt.webp",
  );
  await expect(stripedPreview).toHaveAttribute("loading", "lazy");
  await expect(stripedPreview).toHaveAttribute("alt", "");
  await stripedPreview.scrollIntoViewIfNeeded();
  await expect(stripedPreview).toHaveJSProperty("naturalWidth", 192);
  await expect(
    page
      .getByRole("radiogroup", { name: "Outerwear", exact: true })
      .getByRole("radio", { name: "None" })
      .locator("img"),
  ).toHaveCount(0);
  // search narrows every row; the worn garment stays so the group has a value
  const search = page.getByRole("searchbox", { name: "Search clothes" });
  await search.fill("zzzz");
  await expect(page.getByRole("status")).toContainText("No clothes match");
  await expect(top.getByRole("radio", { checked: true })).toHaveCount(1);
  await search.fill("striped");
  await expect(top.getByRole("radio", { name: "Striped shirt" })).toBeVisible();
  expect(await tiles.count()).toBeLessThan(all);
  await search.fill("");
  await expect(tiles).toHaveCount(all);
  // the style filter
  await page
    .getByRole("radiogroup", { name: "Style", exact: true })
    .getByRole("radio", { name: "Formal", exact: true })
    .click();
  await expect(top.getByRole("radio", { name: "Suit jacket" })).toBeVisible();
  await expect(top.getByRole("radio", { name: "Fitted tee" })).toHaveCount(0);
  await page
    .getByRole("radiogroup", { name: "Style", exact: true })
    .getByRole("radio", { name: "All styles", exact: true })
    .click();
  // arrows still select and focus a garment after filtering to shirts
  await search.fill("shirt");
  await top.getByRole("radio", { name: "Denim shirt" }).press("ArrowRight");
  await expect(striped).toBeFocused();
  await expect(striped).toHaveAttribute("aria-checked", "true");
  await expect(striped).toHaveAttribute("tabindex", "0");
  await search.fill("");
  // a favorite floats to the front of its row and filters on its own
  await page
    .getByRole("button", { name: "Favorite Striped shirt", exact: true })
    .click();
  await expect(tiles.first()).toHaveAccessibleName("Striped shirt");
  await page
    .getByRole("button", { name: "Favorites only", exact: true })
    .click();
  await expect(tiles).toHaveCount(1);
  await page
    .getByRole("button", { name: "Favorites only", exact: true })
    .click();
  // a saved outfit is worn again after the look changes, and survives a reload
  // saving without a name says why nothing happened
  await page
    .getByRole("button", { name: "Save this outfit", exact: true })
    .click();
  await expect(page.getByRole("status")).toContainText(
    "Give the outfit a name",
  );
  await page.getByRole("textbox", { name: "Outfit name" }).fill("Brunch");
  await page
    .getByRole("button", { name: "Save this outfit", exact: true })
    .click();
  await expect(page.getByRole("status")).toHaveCount(0);
  await top.getByRole("radio", { name: "Fitted tee", exact: true }).click();
  const wear = () => readSave(page).then(({ look }) => look?.wear);
  await expect.poll(wear).toMatch(/^[a-z-]+#[0-9a-f]{6}\+tee#/);
  await page.getByRole("button", { name: "Wear Brunch", exact: true }).click();
  await expect.poll(wear).toMatch(/striped-shirt#/);
  // the dressing room drawer reopens by itself after the reload, so the
  // Outfit tab can be clicked right away
  await page.reload();
  await page.getByRole("tab", { name: "Outfit", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Wear Brunch", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Favorite Striped shirt", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await page
    .getByRole("button", { name: "Delete Brunch", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Wear Brunch", exact: true }),
  ).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("the closet shows unowned garments dimmed with shop price and opens the shop", async ({
  page,
}) => {
  test.setTimeout(300_000);
  const errors = collectErrors(page);
  await page.goto(VELVET);
  await page
    .getByRole("button", { name: "Dressing room", exact: true })
    .click();
  // The wardrobe controls can be used while the 3D preview is loading.
  await page.getByRole("tab", { name: "Outfit", exact: true }).click();
  // an unowned boutique garment is visible in its row with price and shop link
  const shopButton = page.getByRole("button", {
    name: "Velour zip hoodie, 60 coins at Glitterbox",
    exact: true,
  });
  await expect(shopButton).toBeVisible();
  await expect(shopButton).toHaveClass(/unowned/);
  await expect(shopButton).toHaveClass(/dimmed/);
  const preview = shopButton.locator("img");
  await expect(preview).toHaveAttribute(
    "src",
    "/closet/garment-velour-hoodie.webp",
  );
  await expect(preview).toHaveAttribute("loading", "lazy");
  await preview.scrollIntoViewIfNeeded();
  await expect(preview).toHaveJSProperty("naturalWidth", 192);
  // clicking the button opens the boutique counter
  await shopButton.click();
  const shop = page.getByRole("dialog", { name: "Glitterbox", exact: true });
  await expect(shop).toBeVisible();
  await expect(shop.getByRole("heading", { name: "Glitterbox" })).toBeVisible();
  await shop.getByRole("button", { name: "Close", exact: true }).click();
  await expect(shop).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("the closet shows unowned whole outfits dimmed with shop price and opens the shop", async ({
  page,
}) => {
  test.setTimeout(300_000);
  const errors = collectErrors(page);
  await page.goto(VELVET);
  await page
    .getByRole("button", { name: "Dressing room", exact: true })
    .click();
  // The wardrobe controls can be used while the 3D preview is loading.
  await page.getByRole("tab", { name: "Outfit", exact: true }).click();
  // an unowned boutique whole outfit is visible in the Outfit radiogroup with price and shop link
  const outfitButton = page
    .getByRole("radiogroup", { name: "Outfit", exact: true })
    .getByRole("button", {
      name: "Y2K velour tracksuit, 60 coins at Glitterbox",
      exact: true,
    });
  await expect(outfitButton).toBeVisible();
  await expect(outfitButton).toHaveClass(/unowned/);
  await expect(outfitButton).toHaveClass(/dimmed/);
  // clicking the tile opens the boutique counter
  await outfitButton.click();
  const shop = page.getByRole("dialog", { name: "Glitterbox", exact: true });
  await expect(shop).toBeVisible();
  await expect(shop.getByRole("heading", { name: "Glitterbox" })).toBeVisible();
  await shop.getByRole("button", { name: "Close", exact: true }).click();
  await expect(shop).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("expanded face shapes show previews and persist with custom colors @avatar", async ({
  page,
}) => {
  test.setTimeout(300_000);
  const errors = collectErrors(page);
  await page.goto(VELVET);
  await page
    .getByRole("button", { name: "Dressing room", exact: true })
    .click();
  await expect(canvasOf(page)).toHaveAttribute("data-studio", "ready", {
    timeout: 150_000,
  });
  const eyes = page.getByRole("radiogroup", { name: "Eye shape", exact: true });
  const lips = page.getByRole("radiogroup", { name: "Lip shape", exact: true });
  for (const group of [eyes, lips]) {
    await group.scrollIntoViewIfNeeded();
    // New choices must show actual previews, rather than hidden broken images.
    const images = group.locator("img");
    await expect
      .poll(() =>
        images.evaluateAll((items) =>
          items.every(
            (item) =>
              item instanceof HTMLImageElement &&
              item.complete &&
              item.naturalWidth > 0 &&
              !item.hidden,
          ),
        ),
      )
      .toBe(true);
    // Wide native feature previews must keep both outer eye corners visible.
    await expect
      .poll(() =>
        images.evaluateAll((items) =>
          items.every((item) => {
            const bounds = item.getBoundingClientRect();
            return Math.abs(bounds.width / bounds.height - 1.6) < 0.02;
          }),
        ),
      )
      .toBe(true);
  }
  await eyes
    .getByRole("radio", { name: "Soft almond", exact: true })
    .press("Enter");
  await lips
    .getByRole("radio", { name: "Fuller lower lip", exact: true })
    .press("Space");
  await page
    .getByRole("textbox", { name: "Eye color hex", exact: true })
    .fill("#12ab34");
  await page
    .getByRole("slider", { name: "Nose length", exact: true })
    .press("End");
  await page.getByRole("tab", { name: "Makeup", exact: true }).click();
  const brows = page.getByRole("radiogroup", { name: "Brows", exact: true });
  await expect(brows.getByRole("radio")).toHaveCount(BROWS.length);
  await brows
    .getByRole("radio", { name: "High arch", exact: true })
    .press("Enter");
  await expect(
    brows.getByRole("radio", { name: "High arch", exact: true }),
  ).toHaveAttribute("aria-checked", "true");
  await expect
    .poll(() =>
      readSave(page).then(({ look }) => {
        return [
          look?.brows,
          look?.face?.slice(8, 12),
          look?.face?.split("|")[1],
        ];
      }),
    )
    .toEqual(["brows-high-arch", "8080", "#12ab34"]);
  await page.reload();
  await expect(canvasOf(page)).toHaveAttribute("data-studio", "ready", {
    timeout: 150_000,
  });
  await expect(
    eyes.getByRole("radio", { name: "Soft almond", exact: true }),
  ).toHaveAttribute("aria-checked", "true");
  await expect(
    lips.getByRole("radio", { name: "Fuller lower lip", exact: true }),
  ).toHaveAttribute("aria-checked", "true");
  await expect(
    page.getByRole("slider", { name: "Nose length", exact: true }),
  ).toHaveValue("1");
  await expect(
    page.getByRole("textbox", { name: "Eye color hex", exact: true }),
  ).toHaveValue("#12ab34");
  await expect(canvasOf(page)).toHaveAttribute("data-frames", "10", {
    timeout: 150_000,
  });
  await expect(page.locator(".loading-veil")).toBeHidden({ timeout: 150_000 });
  await page.screenshot({ path: "test-results/expanded-face-desktop.png" });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("tab", { name: "Makeup", exact: true }).click();
  await expect(
    brows.getByRole("radio", { name: "High arch", exact: true }),
  ).toHaveAttribute("aria-checked", "true");
  await page.screenshot({ path: "test-results/expanded-face-phone.png" });
  expect(errors).toEqual([]);
});

test("natural faces can add and remove eyeshadow and keep that choice after reload", async ({
  page,
}) => {
  test.setTimeout(300_000);
  await page.goto(VELVET);
  // Opens the dressing room if it is shut, then its Makeup tab (the drawer
  // restores its open state after a reload).
  const openMakeup = async () => {
    const toggle = page.getByRole("button", {
      name: "Dressing room",
      exact: true,
    });
    if ((await toggle.getAttribute("aria-expanded")) !== "true")
      await toggle.click();
    await page.getByRole("tab", { name: "Makeup", exact: true }).click();
  };
  await openMakeup();
  const styles = page.getByRole("radiogroup", {
    name: "Eyeshadow style",
    exact: true,
  });
  const none = styles.getByRole("radio", { name: "No eyeshadow", exact: true });
  await expect(none).toHaveAttribute("aria-checked", "true");
  await styles.getByRole("radio", { name: "Smoky", exact: true }).click();
  await expect
    .poll(() => readSave(page).then((save) => save.look?.makeup?.[5]))
    .toBe("2");
  await none.click();
  await expect
    .poll(() => readSave(page).then((save) => save.look?.makeup?.[5]))
    .toBe("4");
  await page.reload();
  await openMakeup();
  await expect(none).toHaveAttribute("aria-checked", "true");
});

test("closet picks (glasses, freckles, bindi, hearing aids, vitiligo, birthmark, eye shape, gait, prosthetic) go into the saved look @avatar", async ({
  page,
}) => {
  // one room load for every pick-and-save check: each load is slow on SwiftShader
  test.setTimeout(300_000);
  await page.goto(VELVET);
  await page
    .getByRole("button", { name: "Dressing room", exact: true })
    .click();
  // the face and skin pickers sit on the dressing room's default tab
  await page
    .getByRole("radiogroup", { name: "Vitiligo" })
    .getByRole("radio", { name: "Patchy" })
    .click();
  await page
    .getByRole("radiogroup", { name: "Birthmark" })
    .getByRole("radio", { name: "Port-wine stain" })
    .click();
  await page
    .getByRole("radiogroup", { name: "Eye shape" })
    .getByRole("radio", { name: "Monolid" })
    .click();
  // makeup code digits 9-10: vitiligo (patchy = 2), birthmark (port-wine = 1)
  await expect
    .poll(async () => {
      const save = await readSave(page);
      return `${(save.look?.makeup ?? "").slice(8, 10)} ${(save.look?.face ?? "")[8]}`;
    })
    // ...and the face code's eye shape digit (monolid = 5)
    .toBe("21 5");
  await page.getByRole("tab", { name: "Makeup" }).click();
  const glasses = page
    .getByRole("radiogroup", { name: "Glasses" })
    .getByRole("radio", { name: "Cat-eye" });
  await glasses.click();
  await expect(glasses).toHaveAttribute("aria-checked", "true");
  // the skin-variation chips (#1682) sit under Skin details on the Makeup tab
  await page
    .getByRole("radiogroup", { name: "Redness" })
    .getByRole("radio", { name: "Rosacea" })
    .click();
  await page
    .getByRole("radiogroup", { name: "Pigmentation" })
    .getByRole("radio", { name: "Melasma" })
    .click();
  await page
    .getByRole("radiogroup", { name: "Tan lines" })
    .getByRole("radio", { name: "Sunglasses" })
    .click();
  await page
    .getByRole("radiogroup", { name: "Freckles" })
    .getByRole("radio", { name: "Lots" })
    .click();
  await page
    .getByRole("radiogroup", { name: "Bindi" })
    .getByRole("radio", { name: "Gold" })
    .click();
  await page
    .getByRole("radiogroup", { name: "Hearing aids" })
    .getByRole("radio", { name: "Teal" })
    .click();
  // the makeup code's digits 7, 8, 11 and 12: freckles (lots = 2), glasses
  // (cat-eye = 2), bindi (gold = 2), hearing aids (teal = 3)
  await expect
    .poll(async () => {
      const save = await readSave(page);
      const code = save.look?.makeup ?? "";
      return `${code.slice(6, 8)}${code.slice(10, 12)} ${code.slice(32, 35)}`;
    })
    // ...and digits 33-35: redness (rosacea = 2), pigment (melasma = 1),
    // tan (sunglasses = 1)
    .toBe("2223 211");
  await page.getByRole("tab", { name: "Body" }).click();
  await page
    .getByRole("radiogroup", { name: "Walk style" })
    .getByRole("radio", { name: "Wheelchair" })
    .click();
  await page
    .getByRole("radiogroup", { name: "Right leg" })
    .getByRole("radio", { name: "Prosthetic" })
    .click();
  await expect
    .poll(async () => {
      const save = await readSave(page);
      return `${save.look?.gait} ${save.look?.limbs}`;
    })
    .toBe("wheelchair 01");
});

test("a hair style picked in the closet survives a reload @avatar", async ({
  page,
}) => {
  // the closet and a reload are slow on CI's SwiftShader
  test.setTimeout(300_000);
  await page.goto(VELVET);
  await page
    .getByRole("button", { name: "Dressing room", exact: true })
    .click();
  await page.getByRole("tab", { name: "Hair" }).click();
  const hair = page.getByRole("radiogroup", { name: "Hair style" });
  const buns = hair.getByRole("radio", { name: "Double buns" });
  await expect(buns).toHaveAttribute("aria-checked", "false");
  await buns.click();
  await expect(buns).toHaveAttribute("aria-checked", "true");
  // the save is written a beat after the click: poll the stored text
  await expect
    .poll(() =>
      page.evaluate(() => localStorage.getItem("daydaze-save-v1") ?? ""),
    )
    .toContain('"hairStyle":"buns"');
  await page.reload();
  await page.getByRole("tab", { name: "Hair" }).click();
  await expect(
    page
      .getByRole("radiogroup", { name: "Hair style" })
      .getByRole("radio", { name: "Double buns" }),
  ).toHaveAttribute("aria-checked", "true");
});

test("the closet's Build makes a man, with a beard, and it survives a reload @avatar", async ({
  page,
}) => {
  test.setTimeout(300_000);
  const errors = collectErrors(page);
  await page.goto(VELVET);
  await page
    .getByRole("button", { name: "Dressing room", exact: true })
    .click();
  await page.getByRole("tab", { name: "Body" }).click();
  await page
    .getByRole("radiogroup", { name: "Build" })
    .getByRole("radio", { name: "Masculine" })
    .click();
  await page
    .getByRole("radiogroup", { name: "Facial hair" })
    .getByRole("radio", { name: "Short beard" })
    .click();
  await page.getByRole("tab", { name: "Hair" }).click();
  await page
    .getByRole("radiogroup", { name: "Hair style" })
    .getByRole("radio", { name: "Crop", exact: true })
    .click();
  const stored = () =>
    page.evaluate(() => localStorage.getItem("daydaze-save-v1") ?? "");
  await expect.poll(stored).toContain('"body":"masculine"');
  await expect.poll(stored).toContain('"beard":"short"');
  await page.reload();
  await page.getByRole("tab", { name: "Body" }).click();
  await expect(
    page
      .getByRole("radiogroup", { name: "Build" })
      .getByRole("radio", { name: "Masculine" }),
  ).toHaveAttribute("aria-checked", "true");
  expect(errors).toEqual([]);
});

test("chat and the closet work while the room is still loading @net", async ({
  page,
}) => {
  test.setTimeout(300_000);
  // hold the room's code back, so it cannot finish loading meanwhile (the
  // route handler waits on `held`, which `release` resolves)
  let release = () => {};
  const held = new Promise<void>((r) => (release = r));
  await page.route("**/rooms/nightlife/VelvetRoom.tsx*", async (route) => {
    await held;
    await route.continue();
  });
  await page.goto(VELVET);
  await expect(page.locator(".loading-veil")).toHaveAttribute(
    "data-ready",
    "false",
  );
  const input = page.getByRole("textbox", { name: "Chat message" });
  await input.fill("still loading in");
  await input.press("Enter");
  await expect(input).toHaveValue("");
  await page
    .getByRole("button", { name: "Dressing room", exact: true })
    .click();
  await page.getByRole("tab", { name: "Hair" }).click();
  const buns = page
    .getByRole("radiogroup", { name: "Hair style" })
    .getByRole("radio", { name: "Double buns" });
  await buns.click();
  await expect(buns).toHaveAttribute("aria-checked", "true");
  // all of that happened before the world drew its tenth frame
  expect(Number(await canvasOf(page).getAttribute("data-frames"))).toBeLessThan(
    10,
  );
  // let the room in: it finishes loading and the veil lifts
  release();
  await expect(page.locator(".loading-veil")).toHaveCount(0, {
    timeout: 240_000,
  });
});

test("on a phone the dressing room and menu open cleanly with no horizontal overflow", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(VELVET);
  await expect(canvasOf(page)).toHaveAttribute("data-frames", "10", {
    timeout: 120_000,
  });
  const toggle = page.getByRole("button", {
    name: "Dressing room",
    exact: true,
  });
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await expect(page.locator("#dressing")).toBeHidden();
  await toggle.click();
  await expect(page.locator("#dressing")).toBeVisible();
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  await expect(
    page.getByRole("heading", { name: "Get the look" }),
  ).toBeFocused();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Menu" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth,
  );
  expect(overflow).toBe(false);
});

test("the dressing room starts closed, closes on Esc and keeps its state", async ({
  page,
}) => {
  // the closet and a reload are slow on CI's SwiftShader
  test.setTimeout(300_000);
  await page.goto(VELVET);
  const toggle = page.getByRole("button", {
    name: "Dressing room",
    exact: true,
  });
  await expect(page.locator("#dressing")).toBeHidden();
  await toggle.click();
  await expect(page.locator("#dressing")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator("#dressing")).toBeHidden();
  await expect(toggle).toBeFocused();
  await toggle.click();
  await page.reload();
  await expect(page.locator("#dressing")).toBeVisible();
  await page.getByRole("button", { name: "Close dressing room" }).click();
  await expect(page.locator("#dressing")).toBeHidden();
  await expect(toggle).toBeFocused();
});

test("pronouns picked in the closet are kept in the look @avatar", async ({
  page,
}) => {
  await page.goto(`${STILL}&room=plaza`);
  await page
    .getByRole("button", { name: "Dressing room" })
    .click({ timeout: 150_000 });
  await page.getByRole("tab", { name: "Body" }).click();
  await page
    .getByRole("radiogroup", { name: "Pronouns" })
    .getByRole("radio", { name: "she/they" })
    .click();
  await expect
    .poll(() =>
      page.evaluate(() => localStorage.getItem("daydaze-save-v1") ?? ""),
    )
    .toContain('"pronouns":"she/they"');
  await page
    .getByRole("radiogroup", { name: "Pronouns" })
    .getByRole("radio", { name: "None shown" })
    .click();
  await expect
    .poll(() =>
      page.evaluate(() => localStorage.getItem("daydaze-save-v1") ?? ""),
    )
    .not.toContain("pronouns");
});

test("a closet that fails to load shows the reload card and keeps the game @avatar", async ({
  page,
}) => {
  test.setTimeout(300_000);
  await page.route("**/src/client/ui/wardrobe/MirrorPanel.tsx*", (route) =>
    route.abort(),
  );
  await page.goto(VELVET);
  const toggle = page.getByRole("button", {
    name: "Dressing room",
    exact: true,
  });
  await toggle.click();
  await expect(page.getByRole("alert")).toContainText("didn't load");
  await expect(page.getByRole("button", { name: "Reload" })).toBeVisible();
  // the game is still there: the drawer closes and the rest of the HUD answers
  await page.getByRole("button", { name: "Close dressing room" }).click();
  await expect(
    page.getByRole("textbox", { name: "Chat message" }),
  ).toBeVisible();
});

test("closet radio groups support arrow-key navigation and single-tab roving focus", async ({
  page,
}) => {
  test.setTimeout(300_000);
  const errors = collectErrors(page);
  await page.goto(VELVET);
  await page
    .getByRole("button", { name: "Dressing room", exact: true })
    .click();
  await expect(canvasOf(page)).toHaveAttribute("data-studio", "ready", {
    timeout: 150_000,
  });

  await page.getByRole("tab", { name: "Makeup", exact: true }).click();
  const brows = page.getByRole("radiogroup", { name: "Brows", exact: true });
  await expect(brows.getByRole("radio")).toHaveCount(BROWS.length);

  // Focus the checked choice
  const checked = brows.locator('button[role="radio"][aria-checked="true"]');
  await checked.focus();
  await expect(checked).toBeFocused();
  const initialText = (await checked.innerText()).trim();

  // Arrow keys compare choices with wrap
  await page.keyboard.press("ArrowRight");
  const next = brows.locator('button[role="radio"][aria-checked="true"]');
  await expect(next).toBeFocused();
  await expect(next).not.toHaveText(initialText);

  await page.keyboard.press("ArrowLeft");
  const reverted = brows.locator('button[role="radio"][aria-checked="true"]');
  await expect(reverted).toBeFocused();
  await expect(reverted).toHaveText(initialText);

  // Tab leaves the group in a single step
  await page.keyboard.press("Tab");
  await expect(brows.locator('button[role="radio"]:focus')).toHaveCount(0);

  expect(errors).toEqual([]);
});
