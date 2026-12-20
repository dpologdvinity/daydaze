// The real city's facades must build and render on distinct streets without
// shader or console errors, and a storefront's doorway must lead inside
// without a cut. Check the low-tier render budget once the street props load.
import { expect, test, type Page } from "@playwright/test";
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
