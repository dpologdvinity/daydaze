// The real city's facades must build and render on distinct streets without
// shader or console errors, and a storefront's doorway must lead inside
// without a cut: the walk-in venues (src/game/city/walkIns.ts) replace the
// old door portals for the clubs and food shops.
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

for (const [spot, at, triangleLimit] of [
  ["downtown spawn", "8,12", 300_000],
  ["Nightlife Row", "113,9", 300_000],
  ["beach", "24,290", 300_000],
  ["park gate", "228,-292", 300_000],
] as const) {
  test(`real city: ${spot} renders within the low-tier budget`, async ({
    page,
  }) => {
    const errors = await prepareCityPage(page);
    const canvas = page.getByRole("img", { name: "3D room view" });
    await page.goto(
      `/?room=city&view=full&quality=low&at=${at}&time=12:00&still=1`,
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

    const triangles = Number(await canvas.getAttribute("data-triangles"));
    const calls = Number(await canvas.getAttribute("data-calls"));
    expect(errors).toEqual([]);
    expect(triangles).toBeGreaterThan(0);
    expect(calls).toBeGreaterThan(0);
    expect.soft(triangles).toBeLessThan(triangleLimit);
    expect.soft(calls).toBeLessThan(250);
  });
}
