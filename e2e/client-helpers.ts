// Shared helpers for the split Playwright client specs (adult, apartment-civic,
// avatar, budgets, city, hud-a11y, real-city, venues): URL presets, the page
// error collector, typed access to the localStorage save, menu and onboarding
// helpers, and dev-build (`__dd`) probes that place the player or tap a
// world object. Specs wait on `data-*` attributes of the 3D canvas (see
// canvasOf), never on fixed timeouts.
import { expect, type BrowserContext, type Page } from "@playwright/test";
import {
  GAS_STATIONS,
  counterOf,
} from "../src/game/city/traffic/gasStations.ts";

// Every test forces the low tier: headless WebGL is SwiftShader on the CPU.
// Most also use still=1 so the scene renders a few frames and then idles.
// prizehold keeps prize cards up: a slow runner polls less often than they last
/** The city URL on the low tier, with the game still running (animated). */
export const LOW = "/?quality=low&prizehold=1";

/** Low tier with `still=1`: render a few frames, then stop (stable shots and asserts). */
export const STILL = "/?quality=low&still=1&prizehold=1";

// the tests that began in the old first room still start there
/** STILL, starting in the Velvet Room (a small interior that loads fast). */
export const VELVET = `${STILL}&room=velvet-room`;

/**
 * Starts recording page errors and console errors; returns the live array so a
 * test can assert it is empty at the end. Ignores the browser's complaint
 * about a missing audio device (headless machines have no sound card).
 */
export function collectErrors(page: Page) {
  const errors: string[] = [];
  page.on("pageerror", (e) => {
    errors.push(`pageerror: ${e.message}`);
    // the stack names the failing call site, which the message alone never does
    console.log(`pageerror stack: ${e.stack ?? "(none)"}`);
  });
  page.on("console", (m) => {
    // headless machines with no sound card: the browser's own complaint
    if (m.text().includes("error from the audio device")) return;
    if (m.type() === "error") errors.push(`console: ${m.text()}`);
  });
  return errors;
}

/** The localStorage key of the game save (matches the app). */
export const SAVE = "daydaze-save-v1";

/** The fields of the save that the tests read back; every one is optional. */
export interface SavedGame {
  body?: Record<string, number>;
  swim?: { style: string; color: string };
  coins?: number;
  firstNight?: { path: string | null; done: boolean };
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
      | "skin"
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
  garden?: {
    produce?: Record<string, number>;
    mastery?: Record<string, { harvests: number; rare: number }>;
  };
  antiqueJournal?: {
    stages: Record<string, string>;
    display?: string;
    commissions: string[];
  };
  crafts?: {
    records: Record<string, { crafted: number; owned: number; best: number }>;
  };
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
export function isSavedGame(value: unknown): value is SavedGame {
  return typeof value === "object" && value !== null;
}

/** The save the game wrote to localStorage, parsed. */
export async function readSave(page: Page): Promise<SavedGame> {
  const raw = await page.evaluate((key) => localStorage.getItem(key), SAVE);
  const parsed: unknown = JSON.parse(raw ?? "{}");
  if (!isSavedGame(parsed)) throw new Error("the save is not an object");
  return parsed;
}

/** Sets the live driving session's passenger, as a second online player would. */
export async function setPassenger(page: Page, passenger: string | null) {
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

/** A fresh save would open the first-visit walkthrough over the test; mark it
 * done (only if the save doesn't say otherwise). Takes a page or a context, so
 * a test that builds its own context can use it too. */
export async function skipOnboarding(target: Page | BrowserContext) {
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

/** Merges `fields` into the save on the tab's first load only, so a reload
 * keeps what the game wrote since (and it commutes with the beforeEach). */
export async function seedSave(page: Page, fields: Record<string, unknown>) {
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
export async function fromMenu(
  page: Page,
  name: string | RegExp,
  timeout = 150_000,
) {
  const toggle = page.getByRole("button", { name: "Menu", exact: true });
  if ((await toggle.getAttribute("aria-expanded", { timeout })) !== "true")
    await toggle.click();
  return page
    .getByRole("dialog", { name: "Menu" })
    .getByRole("button", { name, exact: typeof name === "string" });
}

/** The room's name heading (the page's only level-1 heading). */
export const roomTitle = (page: Page) =>
  page.getByRole("heading", { level: 1 });

/**
 * The 3D canvas, found by its accessible name. It carries the `data-*`
 * attributes tests wait on (`data-frames`, `data-player-x`, ...; see
 * src/client/world/dataset.ts).
 */
export const canvasOf = (page: Page) =>
  page.getByRole("img", { name: "3D room view" });

/** A one-triangle GLB whose material uses an embedded 1x1 PNG (a blob: URL once parsed). */
export function glbWithEmbeddedTexture(): Buffer {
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

/** Puts her at a point in the city (dev build: `__dd`), the way the dev
 * teleport does, so the walker keeps the spot. `precision` is the
 * `toBeCloseTo` digits the reported x must match (0: within half a meter);
 * pass -1 where a body may push her aside (standing on top of a walker). */
export async function placeInCity(
  page: Page,
  [x, z]: readonly [number, number],
  precision = 0,
) {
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
    .toBeCloseTo(x, precision);
}

/** Puts her at the first gas station's counter; returns the station's name. */
export async function walkToGasCounter(page: Page) {
  const station = GAS_STATIONS[0];
  if (!station) throw new Error("no gas station");
  await placeInCity(page, counterOf(station));
  return station.name;
}

/** Taps a home-use hit box in the apartment (dev build: `__dd`): finds the
 * mesh by name, projects its middle onto the canvas and clicks there, so the
 * real pointer path (raycast, then the walk) runs. */
export async function tapHomeUse(page: Page, id: string) {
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

/** Opens the streak calendar a minute before midnight with Close focused,
 * then moves the date past midnight and runs the check-in timer: day 3's
 * milestone card opens over the calendar. */
export async function milestoneOverCalendar(page: Page) {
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

/**
 * Opens the room whose `?debug=1` jump button is named `buttonName` (the shared
 * panel-frame tests use it for tall stations, to check the title and dismissal
 * stay reachable while the panel scrolls, and that dialog names survive the
 * phone breakpoint). The test's own viewport is restored afterward.
 */
export async function openPanelRoom(page: Page, buttonName: string) {
  // On a narrow phone the canvas covers the debug room buttons, so click
  // them at desktop width and then restore the test's viewport.
  const size = page.viewportSize();
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(`${VELVET}&debug=1&time=12:00&date=2026-12-23`);
  await page.getByRole("button", { name: buttonName, exact: true }).click();
  if (size) await page.setViewportSize(size);
}
