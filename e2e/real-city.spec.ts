// The real city's facades must build and render on distinct streets without
// shader or console errors, a walk-in venue's room must stand inside its
// storefront (and report no venue from the sidewalk), the museum's guided tour
// must keep the camera by the venue, and each street spot must stay within the
// low-tier render budget once its props load. Client suite spec
// (e2e/config/playwright.config.ts). It waits on the canvas's `data-*`
// attributes (`data-architecture`, `data-street`, `data-frames`,
// `data-walk-in`), never on fixed timeouts. Console and page errors are
// collected and asserted empty at the end of each test.
import { expect, test, type Page } from "@playwright/test";
import { recordTestMap } from "./test-map.ts";

// on main, record which files each test loads (e2e/test-map.ts), and cap retry timeouts
recordTestMap(test);

/**
 * Marks onboarding done (so the walkthrough does not cover the city) and
 * starts collecting page errors and console errors, returning the live array.
 * Ignores the browser's missing-audio-device complaint on headless machines.
 */
async function prepareCityPage(page: Page): Promise<string[]> {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (
      message.type() === "error" &&
      !message.text().includes("error from the audio device")
    )
      errors.push(message.text());
  });
  await page.addInitScript(() => {
    localStorage.setItem(
      "daydaze-save-v1",
      JSON.stringify({ onboarded: true }),
    );
  });
  return errors;
}

// Little Manila's walk-in row; downtown and Nightlife Row facades are covered
// by the render-budget tests below, which also wait on the facades.
for (const [street, at] of [["Little Manila", "-316,60"]] as const) {
  test(`real city: facades build at ${street}`, async ({ page }) => {
    test.setTimeout(180_000);
    const errors = await prepareCityPage(page);
    const canvas = page.getByRole("img", { name: "3D room view" });
    await page.goto(
      `/?room=city&view=full&quality=low&at=${at}&time=12:00&still=1`,
    );
    await expect(canvas).toHaveAttribute("data-architecture", "ready", {
      timeout: 150_000,
    });
    await expect(canvas).toHaveAttribute("data-architecture-metal", "ready");
    await expect(canvas).toHaveAttribute("data-frames", "10", {
      timeout: 150_000,
    });
    expect(errors).toEqual([]);
  });
}

test("real city: the Velvet Room's room stands inside its storefront @city", async ({
  page,
}) => {
  test.setTimeout(360_000);
  const errors = await prepareCityPage(page);
  const canvas = page.getByRole("img", { name: "3D room view" });
  const heading = page.getByRole("heading", { level: 1 });
  // inside the club's footprint (walkIns.ts: the doorway at 112,-14 opens
  // south onto Nightlife Row): the room mounts in the city, the district
  // heading stays, and the walk-in venue is reported
  await page.goto("/?room=city&view=full&quality=low&at=112,-18&time=22:00");
  await expect(canvas).toHaveAttribute("data-architecture", "ready", {
    timeout: 150_000,
  });
  await expect(canvas).toHaveAttribute("data-frames", "10", {
    timeout: 150_000,
  });
  await expect(canvas).toHaveAttribute("data-walk-in", "velvet-room");
  await expect(heading).toHaveText("Nightlife Row");
  // and on the sidewalk outside the door she is in no venue
  await page.goto("/?room=city&view=full&quality=low&at=112,-8&time=22:00");
  await expect(canvas).toHaveAttribute("data-frames", "10", {
    timeout: 150_000,
  });
  await expect(canvas).toHaveAttribute("data-walk-in", "");
  expect(errors).toEqual([]);
});

// Issue #772 tracks lighter street props. Until then, each ceiling is the
// highest measured CI triangle count at that spot plus 10%, rounded up, so
// some (Nightlife Row) are above the 600,000 low-tier triangle budget.
// Draw calls use the shared 250 low-tier cap. Each tuple is
// [spot name, `at=` x,z, triangle ceiling]; the date, weather and market are
// pinned so the crowd and props do not vary between runs. The triangle and
// call checks are soft so one failure reports both.
for (const [spot, at, triangleLimit] of [
  ["downtown spawn", "8,12", 435_914],
  ["Nightlife Row", "113,9", 784_046],
  ["beach", "24,290", 330_206],
  ["park gate", "228,-292", 352_117],
] as const) {
  test(`real city: ${spot} renders within the low-tier budget`, async ({
    page,
  }) => {
    test.setTimeout(300_000);
    const errors = await prepareCityPage(page);
    const canvas = page.getByRole("img", { name: "3D room view" });
    await page.goto(
      `/?room=city&view=full&quality=low&at=${at}&time=12:00&date=2026-06-15&weather=clear&market=0&still=1`,
      { waitUntil: "commit" },
    );
    await expect(canvas).toHaveAttribute("data-architecture", "ready", {
      timeout: 150_000,
    });
    await expect(canvas).toHaveAttribute("data-architecture-metal", "ready");
    await expect(canvas).toHaveAttribute("data-street", "ready", {
      timeout: 150_000,
    });
    await expect(canvas).toHaveAttribute("data-frames", "10", {
      timeout: 150_000,
    });

    // (`data-street` above covers StreetPieces only.)
    // MeshyStreet mounts in a separate Suspense boundary from StreetPieces.
    // Range culling can leave loaded meshes with zero instances at the park;
    // wait for their mount, rather than requiring a nearby visible prop.
    await page.waitForFunction(
      () => {
        const probe: unknown = Reflect.get(window, "__dd");
        if (typeof probe !== "object" || !probe || !("scene" in probe))
          return false;
        const scene = probe.scene;
        if (typeof scene !== "object" || !scene || !("children" in scene))
          return false;
        return (
          Array.isArray(scene.children) &&
          scene.children.some(
            (mesh: unknown) =>
              typeof mesh === "object" &&
              mesh !== null &&
              "name" in mesh &&
              typeof mesh.name === "string" &&
              mesh.name.startsWith("meshy ") &&
              "count" in mesh &&
              typeof mesh.count === "number" &&
              mesh.count >= 0,
          )
        );
      },
      undefined,
      { timeout: 150_000 },
    );
    const { triangles, calls } = await canvas.evaluate((element) => {
      // The renderer reports the preceding frame, and a still scene draws only
      // on demand: ask for two frames and read the second's paired sample, so
      // it counts a frame drawn with the loaded props, even if values repeat.
      return new Promise<{ triangles: number; calls: number }>((resolve) => {
        let samples = 0;
        const observer = new MutationObserver(() => {
          if (++samples < 2) return;
          observer.disconnect();
          resolve({
            triangles: Number(element.getAttribute("data-triangles")),
            calls: Number(element.getAttribute("data-calls")),
          });
        });
        observer.observe(element, {
          attributes: true,
          attributeFilter: ["data-triangles"],
        });
        const probe: unknown = Reflect.get(window, "__dd");
        const get: unknown =
          typeof probe === "object" && probe ? Reflect.get(probe, "get") : null;
        const state: unknown =
          typeof get === "function" ? Reflect.apply(get, probe, []) : null;
        const invalidate: unknown =
          typeof state === "object" && state
            ? Reflect.get(state, "invalidate")
            : null;
        if (typeof invalidate !== "function")
          throw new Error("No scene to draw");
        Reflect.apply(invalidate, state, [2]);
      });
    });
    console.log(`${spot} (${at}): ${triangles} triangles, ${calls} draw calls`);
    expect(errors).toEqual([]);
    expect(triangles).toBeGreaterThan(0);
    expect(calls).toBeGreaterThan(0);
    expect.soft(triangles).toBeLessThan(triangleLimit);
    expect.soft(calls).toBeLessThan(250);
  });
}

// The museum's guided tour steers the camera in
// room coordinates; inside their city buildings the room is placed and turned,
// so both must land by the venue, not at the city's origin (#874).
/** World positions of the player and camera, plus the dev `hold` state (the tour's venue id). */
type Spot = {
  player: [number, number, number];
  cam: [number, number, number];
  hold: unknown;
};

/** The player's and camera's world positions (dev build: `__dd`). */
async function spot(page: Page): Promise<Spot> {
  return page.evaluate(() => {
    const get = (o: unknown, k: string): unknown =>
      typeof o === "object" && o !== null ? Reflect.get(o, k) : undefined;
    const triple = (a: unknown): [number, number, number] => [
      Number(get(a, "0")),
      Number(get(a, "1")),
      Number(get(a, "2")),
    ];
    const dd: unknown = Reflect.get(window, "__dd");
    const pos = get(get(dd, "player"), "pos");
    const toArray = get(pos, "toArray");
    const eye = get(dd, "eye");
    const hold = get(dd, "hold");
    const held: unknown =
      typeof hold === "function" ? Reflect.apply(hold, dd, []) : "?";
    return {
      player: triple(
        typeof toArray === "function" ? Reflect.apply(toArray, pos, []) : null,
      ),
      cam: triple(
        typeof eye === "function" ? Reflect.apply(eye, dd, []) : null,
      ),
      hold: held,
    };
  });
}

/** True when the point's x/z lies within radius `r` of (x, z); height is ignored. */
const near = (a: [number, number, number], x: number, z: number, r: number) =>
  Math.hypot(a[0] - x, a[2] - z) < r;

// Tuples: [label, `at=` start, expected venue center x/z, the button that
// starts the tour].
for (const [name, at, center, button] of [
  ["the museum's tour", "-262,17", [-262, 20], "The bahay kubo"],
] as const) {
  test(`walk-in: ${name} keeps the camera by the venue`, async ({ page }) => {
    test.setTimeout(420_000);
    const warnings: string[] = [];
    page.on("console", (m) => {
      if (m.type() === "warning" || m.type() === "error") {
        warnings.push(`${m.type()}: ${m.text()}`);
      }
    });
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
    const before = await spot(page);
    await start.click({ timeout: 120_000 });
    // Judged from the camera: it must have moved (> 0.5 from before the tour
    // started), the player must be within 40 of the venue and the camera
    // within 60, and the dev hold must name the museum.
    // The exhibit panel can open before the camera takes its first tour
    // frame. Retry the assertion and keep the final state if it times out.
    await expect(async () => {
      const at = await spot(page);
      const ok =
        near(at.player, center[0], center[1], 40) &&
        near(at.cam, center[0], center[1], 60) &&
        at.hold === "museum" &&
        Math.hypot(...at.cam.map((v, i) => v - before.cam[i])) > 0.5;
      if (!ok) {
        const touring = await page
          .getByRole("button", { name: "Back to the hall" })
          .count();
        const interiors = await canvas.getAttribute("data-interiors");
        throw new Error(
          JSON.stringify({
            at,
            before,
            touring,
            interiors,
            warnings: warnings.slice(-8),
          }),
        );
      }
    }).toPass({ timeout: 90_000 });
  });
}
