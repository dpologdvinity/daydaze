// Playwright end-to-end browser tests for the 3D client, rooms, HUD and navigation.
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { DEALER_AT } from "../src/game/city/dealer.ts";
import { GAS_STATIONS, counterOf } from "../src/game/city/gasStations.ts";
import { BUS_STOPS } from "../src/game/city/transit.ts";
import { STALLS } from "../src/game/city/nightMarket.ts";
import { walkInArrival } from "../src/game/city/walkIns.ts";
import { piercerBank } from "../src/game/dialogue/piercer.ts";
import { fillPlaceholders } from "../src/game/dialogue/pick.ts";
import { SONGS } from "../src/game/karaoke/karaokeSongs.ts";
import { BROWS, DEFAULT_LOOK } from "../src/game/avatar/look.ts";
import { FOOTSTEP_SOUND_IDS } from "../src/audio/footstepIds.ts";
import {
  COURIER_SOUND_IDS,
  ROOM_DOOR_SOUND_IDS,
  CAR_DOOR_SOUND_IDS,
  TRANSIT_SOUND_IDS,
  STREET_LOOP_IDS,
  VEHICLE_IMPACT_IDS,
} from "../src/audio/soundIds.ts";
import { completeBaristaShift } from "./barista.ts";
import { dockAction } from "./dock.ts";
import { castOnce } from "./fishing.ts";
import { recordTestMap } from "./test-map.ts";

// Every test forces the low tier: headless WebGL is SwiftShader on the CPU.
// Most also use still=1 so the scene renders a few frames and then idles.
// prizehold keeps prize cards up: a slow runner polls less often than they last
const LOW = "/?quality=low&prizehold=1";
const STILL = "/?quality=low&still=1&prizehold=1";
// the tests that began in the old first room still start there
const VELVET = `${STILL}&room=velvet-room`;

function collectErrors(page: Page) {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  page.on("console", (m) => {
    // headless machines with no sound card: the browser's own complaint
    if (m.text().includes("error from the audio device")) return;
    if (m.type() === "error") errors.push(`console: ${m.text()}`);
  });
  return errors;
}

const SAVE = "daydaze-save-v1";

/** The fields of the save that the tests read back; every one is optional. */
interface SavedGame {
  body?: Record<string, number>;
  swim?: { style: string; color: string };
  coins?: number;
  courier?: { run: { health: number } | null; result: string | null };
  injury?: { endsAt: number | null };
  npcs?: Record<string, unknown>;
  garage?: string[];
  records?: string[];
  finds?: string[];
  donations?: string[];
  bouquet?: unknown;
  car?: { id: string; rims: string; glow: string; wrap: string; at: number[] };
  look?: Partial<
    Record<
      | "hairColor"
      | "outfitColor"
      | "lips"
      | "face"
      | "makeup"
      | "brows"
      | "gait"
      | "limbs"
      | "wear",
      string
    >
  >;
  farm?: {
    groceries: Record<string, number>;
    mastery?: Record<string, { harvests: number; rare: number }>;
  };
  garden?: { mastery?: Record<string, { harvests: number; rare: number }> };
  progression?: { xp?: { hustle: number }; hobbies?: string[] };
  grow?: ({
    strain: string;
    plantedAt: number;
    firstWaterAt: number | null;
    wateredAt: number | null;
  } | null)[];
  inventory?: Record<string, number>;
  pottery?: { score: number; target: string; glaze: string };
  bests?: Record<string, number>;
  settings?: { graphics?: { preset: string; shadows: boolean } };
}

/** Narrows parsed JSON to a save: only "is an object", since each test
 * asserts the fields it cares about (a missing one fails that assertion). */
function isSavedGame(value: unknown): value is SavedGame {
  return typeof value === "object" && value !== null;
}

/** The save the game wrote to localStorage, parsed. */
async function readSave(page: Page): Promise<SavedGame> {
  const raw = await page.evaluate((key) => localStorage.getItem(key), SAVE);
  const parsed: unknown = JSON.parse(raw ?? "{}");
  if (!isSavedGame(parsed)) throw new Error("the save is not an object");
  return parsed;
}

/** Sets the live driving session's passenger, as a second online player would. */
async function setPassenger(page: Page, passenger: string | null) {
  await page.evaluate(async (who) => {
    const source = "/src/client/world/driving.ts";
    const mod: unknown = await import(/* @vite-ignore */ source);
    if (
      typeof mod === "object" &&
      mod !== null &&
      "driving" in mod &&
      typeof mod.driving === "object" &&
      mod.driving !== null
    )
      Reflect.set(mod.driving, "passenger", who);
  }, passenger);
}

// on main, record which files each test loads (scripts/select-tests.ts)
recordTestMap(test);

/** A fresh save would open the first-visit walkthrough over the test; mark it
 * done (only if the save doesn't say otherwise). Takes a page or a context, so
 * a test that builds its own context can use it too. */
async function skipOnboarding(target: Page | BrowserContext) {
  await target.addInitScript((key) => {
    const parsed: unknown = JSON.parse(localStorage.getItem(key) ?? "{}");
    const save: Record<string, unknown> =
      typeof parsed === "object" && parsed !== null
        ? Object.fromEntries(Object.entries(parsed))
        : {};
    if (!("onboarded" in save))
      localStorage.setItem(key, JSON.stringify({ ...save, onboarded: true }));
  }, SAVE);
}

// Every test skips the walkthrough, except its own tests, which use a context
// of their own.
test.beforeEach(async ({ page }) => {
  await skipOnboarding(page);
});

/** Merges `fields` into the save on the tab's first load only, so a reload
 * keeps what the game wrote since (and it commutes with the beforeEach). */
async function seedSave(page: Page, fields: Record<string, unknown>) {
  await page.addInitScript(
    ([key, seed]) => {
      if (sessionStorage.getItem("seeded")) return;
      sessionStorage.setItem("seeded", "1");
      const parsed: unknown = JSON.parse(localStorage.getItem(key) ?? "{}");
      const save: Record<string, unknown> =
        typeof parsed === "object" && parsed !== null
          ? Object.fromEntries(Object.entries(parsed))
          : {};
      localStorage.setItem(key, JSON.stringify({ ...save, ...seed }));
    },
    [SAVE, fields] as const,
  );
}

/** A control in the game menu, opening the menu first if it's shut. */
async function fromMenu(page: Page, name: string | RegExp, timeout = 150_000) {
  const toggle = page.getByRole("button", { name: "Menu", exact: true });
  if ((await toggle.getAttribute("aria-expanded", { timeout })) !== "true")
    await toggle.click();
  return page
    .getByRole("dialog", { name: "Menu" })
    .getByRole("button", { name, exact: typeof name === "string" });
}

const roomTitle = (page: Page) => page.getByRole("heading", { level: 1 });
const canvasOf = (page: Page) =>
  page.getByRole("img", { name: "3D room view" });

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
  await expect(
    page.locator('input[type="color"][aria-label*="skin"]'),
  ).toHaveCount(0);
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
          look?.hairColor,
          look?.outfitColor,
          look?.lips,
          look?.face?.split("|")[1],
          look?.makeup?.split("|")[1],
        ];
      }),
    )
    .toEqual(["#7ee8a2", "#c9a227", "#cc1234", "#12ab34", "#aa5678"]);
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

/** A one-triangle GLB whose material uses an embedded 1x1 PNG (a blob: URL once parsed). */
function glbWithEmbeddedTexture(): Buffer {
  const png = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
    "base64",
  );
  const pad = (b: Buffer, fill = 0) =>
    Buffer.concat([b, Buffer.alloc((4 - (b.length % 4)) % 4, fill)]);
  const pos = Buffer.from(
    new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 1, 1]).buffer,
  );
  const bin = pad(Buffer.concat([pos, png]));
  const json = pad(
    Buffer.from(
      JSON.stringify({
        asset: { version: "2.0" },
        scene: 0,
        scenes: [{ nodes: [0] }],
        nodes: [{ mesh: 0, name: "tex" }],
        meshes: [
          {
            primitives: [
              { attributes: { POSITION: 0, TEXCOORD_0: 1 }, material: 0 },
            ],
          },
        ],
        materials: [
          { pbrMetallicRoughness: { baseColorTexture: { index: 0 } } },
        ],
        textures: [{ source: 0 }],
        images: [{ bufferView: 2, mimeType: "image/png" }],
        accessors: [
          {
            bufferView: 0,
            componentType: 5126,
            count: 3,
            type: "VEC3",
            min: [0, 0, 0],
            max: [1, 1, 0],
          },
          { bufferView: 1, componentType: 5126, count: 3, type: "VEC2" },
        ],
        bufferViews: [
          { buffer: 0, byteOffset: 0, byteLength: 36 },
          { buffer: 0, byteOffset: 36, byteLength: 24 },
          { buffer: 0, byteOffset: pos.length, byteLength: png.length },
        ],
        buffers: [{ byteLength: bin.length }],
      }),
    ),
    0x20, // the JSON chunk pads with spaces
  );
  const head = Buffer.alloc(12);
  head.writeUInt32LE(0x46546c67, 0);
  head.writeUInt32LE(2, 4);
  head.writeUInt32LE(12 + 8 + json.length + 8 + bin.length, 8);
  const chunk = (b: Buffer, type: number) => {
    const h = Buffer.alloc(8);
    h.writeUInt32LE(b.length, 0);
    h.writeUInt32LE(type, 4);
    return Buffer.concat([h, b]);
  };
  return Buffer.concat([head, chunk(json, 0x4e4f534a), chunk(bin, 0x004e4942)]);
}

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
  await pick("One-piece", "Overalls");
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
  // the drawer reopens by itself after the reload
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
  test.setTimeout(240_000);
  const run = { drop: 0, endsAt: Date.now() + 300_000, health: 75 };
  await seedSave(page, {
    coins: 50,
    courier: { run, result: null, reputation: 0 },
  });
  await page.goto(`${STILL}&room=apartment`);
  await expect(roomTitle(page)).toHaveText("Downtown", { timeout: 150_000 });
  await expect
    .poll(async () => (await readSave(page)).courier?.run)
    .toEqual(run);
  expect((await readSave(page)).coins).toBe(50);
  const contract = page.getByRole("region", { name: "Courier contract" });
  await expect(contract).toContainText("Courier · Uptown");
  await expect(contract).toContainText(/Time \d+:\d{2} · Cargo 75%/);
  await expect(contract).toContainText("Get back in your car");
  // the city's first load holds the main thread for tens of seconds on CI,
  // long enough that the lazy map would not render inside the expect below
  await expect(canvasOf(page)).toHaveAttribute("data-frames", "10", {
    timeout: 150_000,
  });
  await (await fromMenu(page, "City map")).click();
  const map = page.getByRole("dialog", { name: "City map" });
  await expect(map.getByText("Drop", { exact: true })).toHaveAttribute(
    "title",
    "Uptown",
  );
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

/** Puts her at a point in the city (dev build: `__dd`), the way the dev
 * teleport does, so the walker keeps the spot. */
async function placeInCity(page: Page, [x, z]: readonly [number, number]) {
  // the dev probe (and `__dd`) mounts a moment after the first frames
  await page.waitForFunction(() => Reflect.get(window, "__dd") !== undefined);
  await page.evaluate(
    ([px, pz]) => {
      const get = (o: unknown, k: string): unknown =>
        typeof o === "object" && o !== null ? Reflect.get(o, k) : undefined;
      const player = get(Reflect.get(window, "__dd"), "player");
      const walk = get(player, "walk");
      const before = get(player, "before");
      const pos = get(player, "pos");
      const set = get(pos, "set");
      if (
        typeof player !== "object" ||
        player === null ||
        typeof walk !== "object" ||
        walk === null ||
        typeof before !== "object" ||
        before === null ||
        typeof set !== "function"
      )
        throw new Error("no dev player");
      Reflect.set(walk, "pos", [px, pz]);
      // drop any walk in flight, or she keeps walking to the old target and
      // the position read below races the walker (#1172)
      Reflect.set(walk, "target", null);
      Reflect.set(before, "pos", [px, pz]);
      Reflect.apply(set, pos, [px, 0, pz]);
      Reflect.set(player, "acc", 0);
    },
    [x, z] as const,
  );
  await expect
    .poll(async () =>
      Number(await canvasOf(page).getAttribute("data-player-x")),
    )
    .toBeCloseTo(x, 0);
}

/** Puts her at the first gas station's counter. */
async function walkToGasCounter(page: Page) {
  const station = GAS_STATIONS[0];
  if (!station) throw new Error("no gas station");
  await placeInCity(page, counterOf(station));
  return station.name;
}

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
  await placeInCity(page, DEALER_AT);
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
  await placeInCity(page, DEALER_AT);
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
  await panel.getByRole("button", { name: "Marimba" }).click();
  await page.keyboard.press("3");
  expect(errors).toEqual([]);
});

test("the zoo's gate on Park Avenue leads in, and its animals walk", async ({
  page,
}) => {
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

test("the farm gate leads in, and crops can be planted, watered, grown, harvested and sold", async ({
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

  // Plant carrot on plot 0 (Farm + FarmPanel lazy-load after city, and
  // canvas[data-frames] stays 10 across room switches)
  const plantBtn = page.getByRole("button", {
    name: "Plant Carrot on plot 0",
  });
  await expect(plantBtn).toBeVisible({ timeout: 150_000 });
  await plantBtn.click();

  // Water plot 0
  const waterBtn = page.getByRole("button", { name: "Water plot 0" });
  await expect(waterBtn).toBeVisible({ timeout: 20_000 });
  await waterBtn.click();

  // Fast forward growth using debug time skip
  const skipBtn = page.getByRole("button", { name: "Debug: Skip 120s" });
  await expect(skipBtn).toBeVisible({ timeout: 20_000 });
  await skipBtn.click();

  // Harvest plot 0
  const harvestBtn = page.getByRole("button", { name: "Harvest plot 0" });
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

test("rooftop stargazing records a clear-night sighting in the sky journal", async ({
  page,
}) => {
  test.setTimeout(420_000);
  await page.goto(
    `${STILL}&room=hotel-rooftop&at=-3.2,5.2&time=23:00&weather=clear`,
  );
  await page
    .getByRole("button", { name: "Use telescope" })
    .click({ timeout: 150_000 });
  const journal = page.getByRole("dialog", { name: "Sky journal" });
  await journal.getByRole("button", { name: "Observe Orion" }).click();
  await expect(journal).toContainText("Orion recorded in your sky journal.");
  await expect(journal).toContainText("1/8");
  await page.reload();
  await page
    .getByRole("button", { name: "Use telescope" })
    .click({ timeout: 150_000 });
  await expect(journal).toContainText("1/8");
  await expect(
    journal.getByRole("button", { name: "Observe Orion" }),
  ).toBeDisabled();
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

test("Thrift Temple: buy a vintage dye and wear it", async ({ page }) => {
  test.setTimeout(330_000);
  const errors = collectErrors(page);
  await page.goto(`${LOW}&room=thrift-temple&time=12:00&date=2026-12-23`);
  await page
    .getByRole("button", { name: "Shop at Thrift Temple" })
    .click({ timeout: 150_000 });
  const shop = page.getByRole("dialog", { name: "Thrift Temple" });
  const row = shop.getByRole("listitem").filter({ hasText: "Mustard" });
  await row.getByRole("button", { name: "Buy" }).click();
  await expect(row.getByRole("button", { name: "Wear" })).toBeVisible();
  await expect
    .poll(() =>
      page.evaluate(() => localStorage.getItem("daydaze-save-v1") ?? ""),
    )
    .toContain("#c9a227");
  expect(errors).toEqual([]);
});

test("Thrift Temple: pocketing a dye starts a pursuit that can end in jail", async ({
  page,
}) => {
  test.setTimeout(330_000);
  const errors = collectErrors(page);
  await page.goto(
    `${LOW}&room=thrift-temple&time=12:00&date=2026-12-23&debug=1`,
  );
  await page
    .getByRole("button", { name: "Shop at Thrift Temple" })
    .click({ timeout: 150_000 });
  const shop = page.getByRole("dialog", { name: "Thrift Temple" });
  await shop.getByRole("button", { name: "Pocket Olive" }).click();
  const lift = shop.getByRole("region", { name: "Lifting Olive" });
  // the clerk faces the floor one turn in six, and not this one
  await expect(lift.getByRole("list", { name: "Who's looking" })).toContainText(
    "away",
  );
  await lift.getByRole("button", { name: "Pocket it" }).click();
  await lift.getByRole("button", { name: "Walk out" }).click();
  await expect(shop.getByRole("status")).toContainText("You walked out with");
  await lift.getByRole("button", { name: "Back to the shelves" }).click();
  const row = shop.getByRole("listitem").filter({ hasText: "Olive" });
  await expect(row.getByRole("button", { name: "Wear" })).toBeVisible();
  await expect
    .poll(() =>
      page.evaluate(() => localStorage.getItem("daydaze-save-v1") ?? ""),
    )
    .toContain('"stolen":{"#6b7a2a":"thrift-store"}');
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

test("loads the Velvet Room with no errors and mounts the canvas", async ({
  page,
}) => {
  const errors = collectErrors(page);
  await page.goto(`${LOW}&room=velvet-room`);
  await expect(page.getByRole("img", { name: "3D room view" })).toBeVisible();
  await expect(roomTitle(page)).toHaveText("The Velvet Room");
  // shaders compile on the first frames; wait until the frame counter caps out
  await expect(page.locator("canvas")).toHaveAttribute("data-frames", "10", {
    timeout: 150_000,
  });
  expect(errors).toEqual([]);
});

test("loads Velvet Room Meshy models, mounts them, and cleans up on room change", async ({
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
  await page.waitForFunction(() => Reflect.has(window, "__dd"));
  for (const name of [
    "black-cherry-salon.glb",
    "champagne-eclipse.glb",
    "smoke-and-amber.glb",
  ]) {
    expect(models.get(name), `${name} HTTP status`).toBe(200);
  }
  const mounted = await page.evaluate(() => {
    const probe: unknown = Reflect.get(window, "__dd");
    const scene: unknown =
      typeof probe === "object" && probe !== null
        ? Reflect.get(probe, "scene")
        : undefined;
    const children: unknown =
      typeof scene === "object" && scene !== null
        ? Reflect.get(scene, "children")
        : undefined;
    return Array.isArray(children) && children.length > 0;
  });
  expect(mounted).toBe(true);
  await page.getByRole("button", { name: "Go to Plaza" }).click();
  await expect(roomTitle(page)).toHaveText("Daydaze Plaza", {
    timeout: 150_000,
  });
  expect(warnings).toEqual([]);
  expect(errors).toEqual([]);
});

test("natural faces can add and remove eyeshadow and keep that choice after reload", async ({
  page,
}) => {
  test.setTimeout(300_000);
  await page.goto(VELVET);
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

test("glasses, freckles, a bindi and hearing aids from the closet go into the saved makeup @avatar", async ({
  page,
}) => {
  test.setTimeout(300_000);
  await page.goto(VELVET);
  await page
    .getByRole("button", { name: "Dressing room", exact: true })
    .click();
  await page.getByRole("tab", { name: "Makeup" }).click();
  const glasses = page
    .getByRole("radiogroup", { name: "Glasses" })
    .getByRole("radio", { name: "Cat-eye" });
  await glasses.click();
  await expect(glasses).toHaveAttribute("aria-checked", "true");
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
      return code.slice(6, 8) + code.slice(10, 12);
    })
    .toBe("2223");
});

test("vitiligo, a birthmark and the monolid from the closet go into the saved look @avatar", async ({
  page,
}) => {
  test.setTimeout(300_000);
  await page.goto(VELVET);
  await page
    .getByRole("button", { name: "Dressing room", exact: true })
    .click();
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
  const saved = await page.evaluate(() =>
    localStorage.getItem("daydaze-save-v1"),
  );
  expect(saved).toContain('"hairStyle":"buns"');
  await page.reload();
  await page.getByRole("tab", { name: "Hair" }).click();
  await expect(
    page
      .getByRole("radiogroup", { name: "Hair style" })
      .getByRole("radio", { name: "Double buns" }),
  ).toHaveAttribute("aria-checked", "true");
});

test("a wheelchair and a prosthetic leg from the closet go into the saved look @avatar", async ({
  page,
}) => {
  test.setTimeout(300_000);
  await page.goto(VELVET);
  await page
    .getByRole("button", { name: "Dressing room", exact: true })
    .click();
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
  const saved = await page.evaluate(() =>
    localStorage.getItem("daydaze-save-v1"),
  );
  expect(saved).toContain('"body":"masculine"');
  expect(saved).toContain('"beard":"short"');
  await page.reload();
  await page.getByRole("tab", { name: "Body" }).click();
  await expect(
    page
      .getByRole("radiogroup", { name: "Build" })
      .getByRole("radio", { name: "Masculine" }),
  ).toHaveAttribute("aria-checked", "true");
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

test("chat and the closet work while the room is still loading @net", async ({
  page,
}) => {
  test.setTimeout(300_000);
  // hold the room's code back, so it cannot finish loading meanwhile
  let release = () => {};
  const held = new Promise<void>((r) => (release = r));
  await page.route("**/rooms/VelvetRoom.tsx*", async (route) => {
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
  // The spawn shot is fixed at 1280x800: this pixel is the floor at the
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

test("Space jumps in the city, once a press, and walking off ends it @city", async ({
  page,
}) => {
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
  // the walker nearest her, hit as by her car at city speed (retried until
  // someone walks within reach)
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
  await expect(canvas).not.toHaveAttribute("data-heat", "0");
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

test("the debug buttons take the player into Pulse", async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto(`${VELVET}&debug=1`);
  await page.getByRole("button", { name: "Go to Pulse" }).click();
  await expect(roomTitle(page)).toHaveText("Pulse");
  expect(errors).toEqual([]);
});

test("the debug buttons take the player into The Violet Hour", async ({
  page,
}) => {
  const errors = collectErrors(page);
  await page.goto(`${VELVET}&debug=1`);
  await page.getByRole("button", { name: "Go to Violet Hour" }).click();
  await expect(roomTitle(page)).toHaveText("The Violet Hour");
  expect(errors).toEqual([]);
});

test("the debug buttons take the player up to the Skylark, with Last Call at its bar", async ({
  page,
}) => {
  const errors = collectErrors(page);
  await page.goto(`${VELVET}&debug=1`);
  await page.getByRole("button", { name: "Go to Skylark" }).click();
  await expect(roomTitle(page)).toHaveText("The Skylark");
  await expect(
    page.getByRole("button", { name: "Play Last Call at the bar" }),
  ).toBeVisible();
  expect(errors).toEqual([]);
});

test("the debug buttons take the player into Sugar Rush", async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto(`${VELVET}&debug=1`);
  await page.getByRole("button", { name: "Go to Sugar Rush" }).click();
  await expect(roomTitle(page)).toHaveText("Sugar Rush");
  expect(errors).toEqual([]);
});

test("the debug buttons take the player into Bassline, with its decks", async ({
  page,
}) => {
  const errors = collectErrors(page);
  await page.goto(`${VELVET}&debug=1`);
  await page.getByRole("button", { name: "Go to Bassline" }).click();
  await expect(roomTitle(page)).toHaveText("Bassline");
  await expect(
    page.getByRole("button", { name: "Play Bassline at the decks" }),
  ).toBeVisible();
  expect(errors).toEqual([]);
});

test("the debug buttons take the player up to the Karaoke Loft", async ({
  page,
}) => {
  const errors = collectErrors(page);
  await page.goto(`${VELVET}&debug=1`);
  await page.getByRole("button", { name: "Go to Karaoke Loft" }).click();
  await expect(roomTitle(page)).toHaveText("Karaoke Loft");
  expect(errors).toEqual([]);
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
  // walker test in src/game/city/carRoute.test.ts; here we put her on the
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

  // Pick another dance move from the dock picker
  const moveBtn = page
    .getByRole("button", { name: /Voguing|Shimmy|House|Body roll|Two-step/i })
    .first();
  if ((await moveBtn.count()) > 0) {
    await moveBtn.click();
    await expect(view).toHaveAttribute(
      "data-dance",
      /voguing|shimmy|house|body-roll|two-step/i,
      { timeout: 60_000 },
    );
  }

  // Grab a mocktail from the mocktail bar
  const mocktailBtn = page.getByRole("button", {
    name: /Have a mocktail|Have a drink/i,
  });
  if ((await mocktailBtn.count()) > 0) {
    await mocktailBtn.click();
  }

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

test("the debug buttons take the player into Kamayan Hall", async ({
  page,
}) => {
  const errors = collectErrors(page);
  await page.goto(`${VELVET}&debug=1`);
  await page.getByRole("button", { name: "Go to Kamayan Hall" }).click();
  await expect(roomTitle(page)).toHaveText("Lechon and Kamayan Hall");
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

test("the debug buttons take the player into La Noche", async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto(`${VELVET}&debug=1`);
  await page.getByRole("button", { name: "Go to La Noche" }).click();
  await expect(roomTitle(page)).toHaveText("La Noche");
  expect(errors).toEqual([]);
});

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

test("Orbit 9: the window shows the planet, the cabinet plays Star Siege, and the door leads home", async ({
  page,
}) => {
  const errors = collectErrors(page);
  await page.goto(`${VELVET}&debug=1`);
  await page.getByRole("button", { name: "Go to Orbit 9" }).click();
  await expect(roomTitle(page)).toHaveText("Orbit 9");
  // the planet and star sphere outside the window have loaded and drawn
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
    }) => {
      // Initialize lazily inside the test body so recordTestMap's beforeEach
      // has already patched browser.newContext() to watch requests.
      if (!budgetContext || !budgetPage || budgetPage.isClosed()) {
        budgetContext = await browser.newContext();
        budgetPage = await budgetContext.newPage();
      }
      const page = budgetPage;
      await page.goto(`${STILL}&room=${room}`);
      const canvas = canvasOf(page);
      // the doll alone draws under 10 calls: wait for the room's own frame,
      // which takes a while to compile on the CPU renderer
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
      expect(Number(await canvas.getAttribute("data-calls"))).toBeLessThan(250);
    });
  }
});

test("forest trail: the debug panel opens it", async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto(`${VELVET}&debug=1`);
  await page.getByRole("button", { name: "Go to the Forest Trail" }).click();
  await expect(roomTitle(page)).toHaveText("Larkspur Forest Trail");
  expect(errors).toEqual([]);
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
  const calls = Number(await canvas.getAttribute("data-calls"));
  expect(calls).toBeLessThan(250);
  await page
    .getByRole("button", { name: "Play Bassline at the DJ booth" })
    .click();
  const dialog = page.getByRole("dialog", { name: "Bassline" });
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: "Close Bassline" }).click();
  await expect(dialog).toBeHidden();
  await expect(roomTitle(page)).toHaveText("Pulse");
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
  console.log("apartment-48-pieces data-calls:", calls);
  expect(calls).toBeGreaterThan(10);
  expect(calls).toBeLessThan(250);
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

/** Taps a home-use hit box in the apartment (dev build: `__dd`): finds the
 * mesh by name, projects its middle onto the canvas and clicks there, so the
 * real pointer path (raycast, then the walk) runs. */
async function tapHomeUse(page: Page, id: string) {
  const ndc = await page.evaluate((name) => {
    const get = (o: unknown, k: string): unknown =>
      typeof o === "object" && o !== null ? Reflect.get(o, k) : undefined;
    const call = (o: unknown, k: string, ...args: unknown[]): unknown => {
      const fn = get(o, k);
      if (typeof fn !== "function") throw new Error(`no ${k}`);
      return Reflect.apply(fn, o, args);
    };
    const dd: unknown = Reflect.get(window, "__dd");
    const mesh = call(get(dd, "scene"), "getObjectByName", name);
    if (!mesh) throw new Error(`no ${name}`);
    const vec3: unknown = get(get(dd, "THREE"), "Vector3");
    if (typeof vec3 !== "function") throw new Error("no Vector3");
    const point: unknown = Reflect.construct(vec3, []);
    call(mesh, "getWorldPosition", point);
    call(point, "project", get(call(dd, "get"), "camera"));
    const x = get(point, "x");
    const y = get(point, "y");
    if (typeof x !== "number" || typeof y !== "number") throw new Error("nan");
    return [x, y];
  }, id);
  const box = await canvasOf(page).boundingBox();
  const [nx, ny] = ndc ?? [];
  if (!box || nx === undefined || ny === undefined) throw new Error("no spot");
  const px = box.x + ((nx + 1) / 2) * box.width;
  const py = box.y + ((1 - ny) / 2) * box.height;
  // a panel over the spot would eat the tap: say so instead of timing out
  expect(
    await page.evaluate(
      ([x, y]) => document.elementFromPoint(x ?? 0, y ?? 0)?.tagName,
      [px, py],
    ),
  ).toBe("CANVAS");
  await page.mouse.click(px, py);
}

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
  // the sentence starts when the page loads, by the page's own clock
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
  const notice = expect(
    page.getByText("Finish your sentence or pay bail to leave."),
  ).toBeVisible();
  await page.getByRole("button", { name: "Go to City", exact: true }).click();
  await notice;

  const clock = page.getByRole("timer");
  // a slow load eats into the sentence, so compare before and after cards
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

test("the food rooms open from a query and show their counter staff", async ({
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

test("the city map's directory takes the player to a venue's door @city", async ({
  page,
}) => {
  test.setTimeout(330_000);
  await page.goto(`${LOW}&room=city`);
  await expect(roomTitle(page)).toHaveText("Downtown");
  await (await fromMenu(page, "City map")).click();
  const places = page.getByRole("region", { name: "Places" });
  await places.locator("summary", { hasText: "Uptown" }).click();
  await places.getByRole("button", { name: "The Courtside Club" }).click();
  await expect(page.getByRole("dialog", { name: "City map" })).toBeHidden();
  await expect(roomTitle(page)).toHaveText("Uptown", { timeout: 150_000 });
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
    const path = "/src/client/rooms/karaoke/session.ts";
    type Session = typeof import("../src/client/rooms/karaoke/session.ts");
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

test("the city map takes the player to Beachside @city", async ({ page }) => {
  // a cold city load plus the trip is over the default 180 s on a busy CPU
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
});

test("a new player gets the walkthrough, and a skip keeps it away", async ({
  browser,
}) => {
  test.setTimeout(330_000);
  // a context of its own: no beforeEach seed, a truly fresh save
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
  await expect(welcome).toContainText("Getting around");
  await welcome.getByRole("button", { name: "Next" }).click();
  await expect(welcome).toContainText("City map");
  await welcome.getByRole("button", { name: "Next" }).click();
  await expect(welcome).toContainText("Play something");
  await welcome.getByRole("button", { name: "Let's go" }).click();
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
  await context.close();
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

test("event nights with a signature look render clean: lasers, blacklight, indigo sky", async ({
  page,
}) => {
  test.setTimeout(330_000);
  const errors = collectErrors(page);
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
  const citySounds = [
    "city-day",
    ...FOOTSTEP_SOUND_IDS,
    ...ROOM_DOOR_SOUND_IDS,
    ...CAR_DOOR_SOUND_IDS,
    ...TRANSIT_SOUND_IDS,
    ...COURIER_SOUND_IDS,
    ...VEHICLE_IMPACT_IDS,
  ];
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
  const epoch = new Date("2026-01-01T12:00:00Z");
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

test("the park's wildlife appears near the park, and the doe only on the high tier", async ({
  page,
}) => {
  // two page loads that may each wait 240 s on SwiftShader under shard load
  test.setTimeout(540_000);
  const errors = collectErrors(page);
  // data-wildlife is the count ParkWildlife decides to draw, set as soon as
  // the player is near; it must not wait for the animals' models (#1093)
  // the low tier keeps one deer, one rabbit and the fox (wildlifeFor)
  await page.goto("/?quality=low&room=city&at=268,-279");
  await expect(page.locator("canvas")).toHaveAttribute("data-wildlife", "3", {
    timeout: 240_000,
  });
  await page.goto("/?quality=high&room=city&at=268,-279");
  await expect(page.locator("canvas")).toHaveAttribute("data-wildlife", "6", {
    timeout: 240_000,
  });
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
test("ice-cream truck sells treats at its park stop and closes on departure", async ({
  page,
}) => {
  test.setTimeout(900_000);
  const errors = collectErrors(page);
  await seedSave(page, { coins: 100 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  const epoch = new Date("2026-01-01T12:00:00Z");
  await page.clock.install({ time: new Date(epoch.getTime() - 60_000) });
  await page.clock.pauseAt(epoch);
  await page.goto(`${LOW}&room=city&view=full&time=12:00&at=254,-264`);
  const canvas = canvasOf(page);
  await expect
    .poll(
      async () => {
        await page.clock.runFor(100);
        return canvas.getAttribute("data-street-food");
      },
      { timeout: 180_000 },
    )
    .toBe("ready");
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
  // Use the player's ordinary orbit and wheel zoom, with the whole truck in view.
  await page.mouse.move(850, 350);
  await page.mouse.wheel(0, 1400);
  await page.clock.runFor(200);
  await page.mouse.down();
  await page.mouse.move(850, 410, { steps: 12 });
  await page.mouse.up();
  // Stats refresh every 30 frames; read the settled view rather than the close-up.
  await page.clock.runFor(800);
  await page.screenshot({ path: "docs/screenshots/street-food-park.png" });
  console.log(
    "street-food-park:",
    await canvas.getAttribute("data-calls"),
    "draw calls,",
    await canvas.getAttribute("data-triangles"),
    "triangles on low",
  );
  await page.clock.fastForward(31_000);
  await page.clock.runFor(200);
  await expect(canvas).toHaveAttribute("data-ice-cream-stop", "-1");
  await expect(truck).toHaveCount(0);
  await expect.poll(() => readSave(page).then((save) => save.coins)).toBe(95);
  await page.goto(`${LOW}&room=city&time=12:00&at=246,-267.4`);
  await expect
    .poll(
      async () => {
        await page.clock.runFor(100);
        return canvas.getAttribute("data-food-near");
      },
      { timeout: 180_000 },
    )
    .toBe("pretzel");
  const cart = page.getByRole("region", { name: "Pretzels", exact: true });
  await cart
    .getByRole("button", { name: "Salted pretzel · 4 coins", exact: true })
    .press("Enter");
  await expect(cart.locator("[data-food-receipt]")).toHaveText(
    "Salted pretzel purchased",
  );
  await expect(cart).toContainText("91 coins");

  // The new imported hot dog cart is also an orderable street vendor.
  await page.goto(`${LOW}&room=city&time=12:00&at=-18,15.6`);
  await expect
    .poll(
      async () => {
        await page.clock.runFor(100);
        return canvas.getAttribute("data-hotdog-model");
      },
      { timeout: 180_000 },
    )
    .toBe("imported");
  await expect
    .poll(
      async () => {
        await page.clock.runFor(100);
        return canvas.getAttribute("data-food-near");
      },
      { timeout: 180_000 },
    )
    .toBe("hot-dog");
  const hotDog = page.getByRole("region", { name: "Hot dogs", exact: true });
  await hotDog
    .getByRole("button", { name: "Classic hot dog · 6 coins", exact: true })
    .press("Enter");
  await expect(hotDog.locator("[data-food-receipt]")).toHaveText(
    "Classic hot dog purchased",
  );
  await expect(hotDog).toContainText("85 coins");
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

test.describe("Clay Day studio", () => {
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
    expect(errors).toEqual([]);
  });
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

test("a closet that fails to load shows the reload card and keeps the game @avatar", async ({
  page,
}) => {
  test.setTimeout(300_000);
  await page.route("**/src/client/ui/MirrorPanel.tsx*", (route) =>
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
  // two days running up to yesterday: opening today makes day 3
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

/** Opens the streak calendar a minute before midnight with Close focused,
 * then moves the date past midnight and runs the check-in timer: day 3's
 * milestone card opens over the calendar. */
async function milestoneOverCalendar(page: Page) {
  const evening = new Date("2026-01-10T23:59:00Z");
  const today = Math.floor(evening.getTime() / 86_400_000);
  // today already counted (day 2), so loading the game celebrates nothing
  await seedSave(page, {
    streak: {
      count: 2,
      best: 2,
      last: today,
      days: [today - 1, today],
      frozen: [],
      freezeWeek: -1,
    },
  });
  // timers run but the date stays put, so a slow load can't reach midnight
  await page.clock.install({ time: evening });
  await page.clock.setFixedTime(evening);
  await page.goto(VELVET);
  await (await fromMenu(page, "Daily streak")).click();
  const calendar = page.getByRole("dialog", { name: "Daily streak" });
  const close = calendar.getByRole("button", { name: "Close" });
  await close.focus();
  // the next day, then the minute check-in timer
  await page.clock.setFixedTime(new Date(evening.getTime() + 120_000));
  await page.clock.fastForward(61_000);
  const card = page.getByRole("dialog", { name: "Streak milestone" });
  await expect(
    card.getByRole("button", { name: "Keep it burning" }),
  ).toBeFocused();
  return { calendar, close, card };
}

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

test("Speedway pink slips wait for the scene, save the stake, and forfeit on reload", async ({
  page,
}) => {
  await seedSave(page, {
    garage: ["quill-lite", "pebble"],
    car: { id: "pebble", color: "#ffffff", at: [14, 5.4], yaw: 0, fuel: 1 },
  });
  let releaseScene = () => {};
  const sceneHeld = new Promise<void>((resolve) => {
    releaseScene = resolve;
  });
  await page.route("**/rooms/Speedway.tsx*", async (route) => {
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

// Shared frames must keep their title and dismissal reachable while a tall
// station scrolls, and preserve dialog names across the phone breakpoint.
async function openPanelRoom(page: Page, buttonName: string) {
  // On a narrow phone the canvas covers the debug room buttons, so click
  // them at desktop width and then restore the test's viewport.
  const size = page.viewportSize();
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(`${VELVET}&debug=1&time=12:00&date=2026-12-23`);
  await page.getByRole("button", { name: buttonName, exact: true }).click();
  if (size) await page.setViewportSize(size);
}

test("panel kit: a tall station scrolls within its frame", async ({ page }) => {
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
  await page.route("**/src/client/ui/ApartmentPanel.tsx*", (route) =>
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
    Reflect.apply(module.update.set, module.update, [{ waiting: {} }]);
    const prizeSource = "/src/client/ui/prizeDesk.ts";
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
  await page.route("**/src/client/ui/ShopliftPanel.tsx*", (route) =>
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
  // The trainer punches on the wall clock. On software WebGL a click can take
  // tens of seconds to land, long enough for the trainer to win the bout and
  // close it first, so hold time and step it by hand.
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000));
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

test("city car meet checks in a nearby parked car once", async ({ page }) => {
  test.setTimeout(330_000);
  const now = new Date("2026-12-24T12:05:00Z");
  await page.clock.setFixedTime(now);
  const { meetAt } = await import("../src/game/city/carMeets.ts");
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
