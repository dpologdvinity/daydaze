// The museum's guided tour and the aquarium's seal show steer the camera and
// (for the tour) place the player in room coordinates. Inside their city
// buildings the room is placed and turned, so both must land by the venue,
// not at the city's origin, #874.
import { expect, test, type Page } from "@playwright/test";
import { recordTestMap } from "./test-map.ts";

// on main, record which files each test loads (scripts/select-tests.ts)
recordTestMap(test);

type Spot = { player: [number, number, number]; cam: [number, number, number] };

/** The player's and camera's world positions (dev build: `__dd`, and the
 * canvas's `camera()` accessor from the dev probe). */
async function spot(page: Page): Promise<Spot> {
  return page.evaluate(() => {
    const get = (o: unknown, k: string): unknown =>
      typeof o === "object" && o !== null ? Reflect.get(o, k) : undefined;
    const toArray = (v: unknown): [number, number, number] => {
      const f = get(v, "toArray");
      const a: unknown =
        typeof f === "function" ? Reflect.apply(f, v, []) : undefined;
      const n = (i: number) => Number(get(a, String(i)));
      return [n(0), n(1), n(2)];
    };
    const cam = get(document.querySelector("canvas"), "camera");
    const camera: unknown =
      typeof cam === "function" ? Reflect.apply(cam, undefined, []) : undefined;
    return {
      player: toArray(get(get(Reflect.get(window, "__dd"), "player"), "pos")),
      cam: toArray(get(camera, "position")),
    };
  });
}

const near = (a: [number, number, number], x: number, z: number, r: number) =>
  Math.hypot(a[0] - x, a[2] - z) < r;

for (const [name, at, center, button] of [
  ["the aquarium's seal show", "238,-241", [238, -237], "Start the seal show"],
  ["the museum's tour", "-262,17", [-262, 20], "The bahay kubo"],
] as const) {
  test(`walk-in: ${name} keeps the camera by the venue`, async ({ page }) => {
    test.setTimeout(420_000);
    await page.addInitScript(() => {
      localStorage.setItem(
        "daydaze-save-v1",
        JSON.stringify({ onboarded: true }),
      );
    });
    await page.goto(`/?room=city&quality=low&at=${at}&time=14:00`);
    const canvas = page.getByRole("img", { name: "3D room view" });
    await expect(canvas).toHaveAttribute("data-frames", "10", {
      timeout: 200_000,
    });
    await page.waitForFunction(() => Reflect.get(window, "__dd") !== undefined);
    const start = page.getByRole("button", { name: button }).first();
    await start.click({ timeout: 120_000 });
    await expect
      .poll(
        async () => near((await spot(page)).player, center[0], center[1], 40),
        {
          timeout: 30_000,
        },
      )
      .toBe(true);
    // the camera has come round by the venue, not off at the city's origin
    await expect
      .poll(
        async () => near((await spot(page)).cam, center[0], center[1], 60),
        {
          timeout: 30_000,
        },
      )
      .toBe(true);
  });
}
