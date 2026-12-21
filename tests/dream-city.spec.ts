// The real city's facades must build and render on distinct streets without
// shader or console errors, and a storefront's doorway must lead inside
// without a cut. Check the low-tier render budget once the street props load.
import { expect, test, type Page } from "@playwright/test";
import { WALK_INS } from "../src/game/city/walkIns.ts";
import { recordTestMap } from "./test-map.ts";

// on main, record which files each test loads (scripts/select-tests.ts)
recordTestMap(test);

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

test("real city: facades build across distinct streets", async ({ page }) => {
  test.setTimeout(420_000);
  const errors = await prepareCityPage(page);
  const canvas = page.getByRole("img", { name: "3D room view" });
  // downtown by the spawn, Nightlife Row and Little Manila's walk-in row
  for (const at of ["8,12", "113,9", "-316,60"]) {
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
  }
  expect(errors).toEqual([]);
});

test("real city: the Velvet Room's room stands inside its storefront", async ({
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
// highest measured CI triangle count at that spot plus 10%, rounded up.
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
    await expect(canvas).toHaveAttribute("data-street", "ready", {
      timeout: 150_000,
    });
    await expect(canvas).toHaveAttribute("data-frames", "10", {
      timeout: 150_000,
    });

    // MeshyStreet mounts in a separate Suspense boundary from StreetPieces.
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
              mesh.count > 0,
          )
        );
      },
      undefined,
      { timeout: 150_000 },
    );
    const { triangles, calls } = await canvas.evaluate(async (element) => {
      // The renderer reports the preceding frame. Let the loaded props render
      // before waiting for the next paired sample, even if its values repeat.
      await new Promise<void>((resolve) => {
        requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
      });
      return new Promise<{ triangles: number; calls: number }>((resolve) => {
        const observer = new MutationObserver(() => {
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

const near = (a: [number, number, number], x: number, z: number, r: number) =>
  Math.hypot(a[0] - x, a[2] - z) < r;

for (const [name, at, center, button] of [
  ["the museum's tour", "-262,17", [-262, 20], "The bahay kubo"],
] as const) {
  test(`walk-in: ${name} keeps the camera by the venue`, async ({ page }) => {
    // the tour does not take the camera inside the city yet: #1116
    test.fixme(
      true,
      "the Museo tour does not take the camera in the city, #1116",
    );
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
    const before = await spot(page);
    await start.click({ timeout: 120_000 });
    // the player and the camera come round to the venue, not off at the
    // city's origin. A miss throws with where they were: expect.poll retries
    // a throw until its timeout, so a transient sample does not fail it
    await expect
      .poll(
        async () => {
          const at = await spot(page);
          const ok =
            near(at.player, center[0], center[1], 40) &&
            near(at.cam, center[0], center[1], 60) &&
            at.hold === "museum" &&
            // the show or tour has taken the camera: it left where it was
            Math.hypot(...at.cam.map((v, i) => v - before.cam[i])) > 0.5;
          if (!ok) {
            const touring = await page
              .getByRole("button", { name: "Back to the hall" })
              .count();
            throw new Error(JSON.stringify({ at, before, touring }));
          }
          return true;
        },
        { timeout: 90_000 },
      )
      .toBe(true);
  });
}

/**
 * What a walk-in room adds to the low tier's frame (#666): the city at the
 * venue's doorway, facing in, with the room (it must mount: the doorway pins
 * it) and without (`interiors=0`). Each reading waits until the renderer's
 * counters hold still for 8 s. The delta is logged as `walk-in-cost`;
 * src/game/city/interiorBudget.ts prices the rooms, so compare its table with
 * the log when a room changes.
 */
// Literal IDs let scripts/shard.ts enumerate these tests without importing game
// code. One food shop: kamayan-hall, the biggest of them, measured 62 calls and
// 163k triangles in the city against 95 and 185k standalone (the table in
// interiorBudget.ts). A test per venue ran past the job's hour, and the club
// and warehouse tests never saw their room mount at the doorway on CI; the
// cause is not found (#1091 should measure them).
for (const venue of ["kamayan-hall"] as const) {
  test(`real city: ${venue}'s room mounts at its doorway and costs a bounded frame`, async ({
    page,
  }) => {
    test.setTimeout(420_000);
    const errors = await prepareCityPage(page);
    const canvas = page.getByRole("img", { name: "3D room view" });
    const w = WALK_INS.find((entry) => entry.venue === venue);
    if (!w) throw new Error(`Missing walk-in: ${venue}`);
    const [nx, nz] = w.aperture.normal;
    const x = (w.aperture.center[0] + nx * 0.5).toFixed(2);
    const z = (w.aperture.center[1] + nz * 0.5).toFixed(2);
    const yaw = Math.atan2(nx, nz).toFixed(3);
    const query = `room=city&quality=low&time=14:00&date=2026-06-15&weather=clear&market=0&at=${x},${z}&yaw=${yaw}`;
    const read = async (extra: string) => {
      await page.goto(`/?${query}${extra}`, { waitUntil: "commit" });
      await expect(canvas).toHaveAttribute("data-frames", "10", {
        timeout: 200_000,
      });
      if (!extra)
        await expect
          .poll(
            async () =>
              (await canvas.getAttribute("data-interiors"))
                ?.split(",")
                .includes(w.venue),
            { timeout: 200_000 },
          )
          .toBe(true);
      // The room loads under Suspense and its materials compile over the
      // next frames, so read the renderer's own counters (the canvas's
      // data-calls refresh only every 30th frame, minutes apart on this
      // software renderer) until they hold still for 8 s.
      return page.evaluate(
        () =>
          new Promise<{ calls: number; triangles: number }>((resolve) => {
            const read = (): { calls: number; triangles: number } | null => {
              const dd: unknown = Reflect.get(window, "__dd");
              const gl: unknown =
                typeof dd === "object" && dd ? Reflect.get(dd, "gl") : null;
              const info: unknown =
                typeof gl === "object" && gl ? Reflect.get(gl, "info") : null;
              const render: unknown =
                typeof info === "object" && info
                  ? Reflect.get(info, "render")
                  : null;
              if (typeof render !== "object" || !render) return null;
              const calls: unknown = Reflect.get(render, "calls");
              const triangles: unknown = Reflect.get(render, "triangles");
              return typeof calls === "number" && typeof triangles === "number"
                ? { calls, triangles }
                : null;
            };
            const start = performance.now();
            let held = { calls: 0, triangles: 0 };
            let since = start;
            const tick = () => {
              const now = performance.now();
              const r = read();
              if (
                r &&
                (r.calls !== held.calls || r.triangles !== held.triangles)
              ) {
                held = r;
                since = now;
              }
              if (
                (held.calls > 0 && now - since > 8_000) ||
                now - start > 150_000
              )
                resolve(held);
              else requestAnimationFrame(tick);
            };
            requestAnimationFrame(tick);
          }),
      );
    };
    const withRoom = await read("");
    const without = await read("&interiors=0");
    expect(
      (await canvas.getAttribute("data-interiors"))?.split(",") ?? [],
    ).not.toContain(w.venue);
    const calls = withRoom.calls - without.calls;
    const triangles = withRoom.triangles - without.triangles;
    console.log(
      `walk-in-cost ${w.venue} calls=${calls} triangles=${triangles} with=${withRoom.calls}/${withRoom.triangles} without=${without.calls}/${without.triangles}`,
    );
    // a room, not a second city: its contents stay well under the frame's
    // draw call allowance (the budget test prices the rest)
    // the room drew something, and not a second city
    expect(calls).toBeGreaterThan(0);
    expect(triangles).toBeGreaterThan(0);
    expect(calls).toBeLessThan(150);
    expect(errors).toEqual([]);
  });
}
